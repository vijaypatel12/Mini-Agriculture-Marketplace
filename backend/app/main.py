from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exception_handlers import http_exception_handler
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import IntegrityError
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.config import settings
from app.init_db import init_db
from app.routers import addresses, admin, auth, cart, catalog, invoices, offers, orders, products


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(title="Bharat Agrolink Marketplace API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=settings.cors_origin_regex or None,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],  # lets the browser read the invoice file name
)


@app.exception_handler(IntegrityError)
def handle_integrity_error(_request: Request, _exc: IntegrityError) -> JSONResponse:
    # Reached when two requests race past the friendlier checks in the routers.
    return JSONResponse({"detail": "Conflicts with existing data; please retry"}, status_code=409)


for module in (auth, catalog, products, cart, orders, admin, invoices, addresses, offers):
    app.include_router(module.router)

# Photos of the sample products, kept in the repository so they survive every
# deploy and restart (uploads do not on hosts without permanent storage).
app.mount("/api/static", StaticFiles(directory=Path(__file__).parent / "static"), name="static")

# Uploaded product images. Only files the upload endpoint wrote are ever in here.
settings.upload_dir.mkdir(parents=True, exist_ok=True)
app.mount("/api/uploads", StaticFiles(directory=settings.upload_dir), name="uploads")


@app.get("/api/health", tags=["Health"])
def health():
    return {"status": "ok"}


@app.exception_handler(404)
async def serve_frontend(request: Request, exc: StarletteHTTPException):
    """Anything that is not an API route belongs to the built frontend: a real
    file is sent as it is, and every other path gets the app, which picks the page."""
    dist = settings.frontend_dist.resolve()
    path = request.url.path
    is_page = request.method == "GET" and path != "/api" and not path.startswith("/api/")
    if not is_page or not (dist / "index.html").is_file():
        return await http_exception_handler(request, exc)
    file = (dist / path.lstrip("/")).resolve()
    if file.is_file() and file.is_relative_to(dist):
        return FileResponse(file)
    return FileResponse(dist / "index.html")
