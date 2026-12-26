import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { EmptyState } from "../components/Feedback";

export default function NotFound() {
  return (
    <div className="container-page py-20">
      <EmptyState
        icon={Compass}
        title="Page not found"
        message="The page you are looking for does not exist or has been moved."
        action={
          <div className="flex flex-wrap justify-center gap-3">
            <Link to="/" className="btn btn-primary">
              Go to home
            </Link>
            <Link to="/products" className="btn btn-outline">
              Browse products
            </Link>
          </div>
        }
      />
    </div>
  );
}
