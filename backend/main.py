"""
Braille Full-Stack Application Entry Point.
FastAPI Application serving API endpoints and static frontend assets.
"""

import os
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, HTMLResponse
from backend.api.routes import router as api_router

# Base paths — resolve frontend whether running locally or on Vercel
# __file__ can be either backend/main.py OR api/index.py (Vercel), so search upward
_THIS_DIR = Path(__file__).resolve().parent
# Walk up until we find a 'frontend' sibling directory (max 3 levels)
FRONTEND_DIR: Path | None = None
for _candidate in [_THIS_DIR, _THIS_DIR.parent, _THIS_DIR.parent.parent]:
    _f = _candidate / "frontend"
    if _f.exists():
        FRONTEND_DIR = _f
        break

app = FastAPI(
    title="Braille Translator & Accessibility Suite API",
    description="High-performance bidirectional Braille translation engine with Grade 1 & 2 UEB support, Perkins keyboard simulation, and educational tools.",
    version="1.0.0",
)

# Enable CORS for flexible local development and embedded webviews
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API routes
app.include_router(api_router)

# Mount static files if frontend directory exists
if FRONTEND_DIR and FRONTEND_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")

    @app.get("/", response_class=FileResponse)
    async def serve_index():
        index_file = FRONTEND_DIR / "index.html"
        if index_file.exists():
            return FileResponse(str(index_file))
        return HTMLResponse("<h1>Frontend not found</h1>", status_code=404)
else:
    @app.get("/")
    async def serve_index_fallback():
        return {"message": "BrailleVerse API is running. Frontend not found at expected path."}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.main:app", host="127.0.0.1", port=8000, reload=True)
