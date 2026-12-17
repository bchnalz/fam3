"use client";

export function RetryButton() {
  return (
    <button type="button" className="btn" onClick={() => window.location.reload()}>
      Coba lagi
    </button>
  );
}
