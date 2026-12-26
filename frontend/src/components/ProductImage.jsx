import { useEffect, useState } from "react";
import { resolveImageUrl } from "../services/api";
import { categoryStyle } from "../utils/categories";

/**
 * Shows the product photo. Products without one (or with a broken link)
 * get a tile in their category's colour instead of a broken image.
 */
export default function ProductImage({ product, className = "", iconClassName = "size-14" }) {
  const [failed, setFailed] = useState(false);
  const src = resolveImageUrl(product?.image_url);

  useEffect(() => setFailed(false), [src]);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={product.name}
        loading="lazy"
        onError={() => setFailed(true)}
        className={`object-cover ${className}`}
      />
    );
  }

  const { icon: Icon, tile } = categoryStyle(product?.category?.name);
  return (
    <div
      role="img"
      aria-label={product?.name ?? "Product"}
      className={`flex items-center justify-center bg-linear-to-br ${tile} ${className}`}
    >
      <Icon className={`opacity-80 ${iconClassName}`} strokeWidth={1.4} />
    </div>
  );
}
