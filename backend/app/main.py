from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import IntegrityError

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

# Uploaded product images. Only files the upload endpoint wrote are ever in here.
settings.upload_dir.mkdir(parents=True, exist_ok=True)
app.mount("/api/uploads", StaticFiles(directory=settings.upload_dir), name="uploads")


@app.get("/api/health", tags=["Health"])
def health():
    return {"status": "ok"}
