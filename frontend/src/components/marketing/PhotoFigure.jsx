import "./marketing.css";

// ==========================================
// PHOTO FIGURE
// ==========================================
// Responsive real photograph (WebP srcset + JPEG fallback) in a glass frame
// with a soft brand tint and a small photographer credit.

function PhotoFigure({ photo, sizes = "(max-width: 900px) 92vw, 560px" }) {
  return (
    <figure className="mk-photo">
      <div className="mk-photo__frame">
        <picture>
          <source type="image/webp" srcSet={photo.webpSrcSet} sizes={sizes} />
          <img
            src={photo.fallback}
            alt={photo.alt}
            width={1200}
            height={900}
            loading="lazy"
            decoding="async"
            className="mk-photo__img"
          />
        </picture>
        <span className="mk-photo__tint" aria-hidden="true" />
      </div>
      <figcaption className="mk-photo__credit">
        Photo:{" "}
        <a href={photo.credit.url} target="_blank" rel="noopener noreferrer">
          {photo.credit.name}
        </a>{" "}
        on Unsplash
      </figcaption>
    </figure>
  );
}

export default PhotoFigure;
