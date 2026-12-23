import json
import re
from pathlib import Path
from urllib.error import URLError
from urllib.parse import quote, urlparse
from urllib.request import urlopen

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, RedirectResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles


BASE_DIR = Path(__file__).resolve().parent
MEDIA_DIR = BASE_DIR / "media"

PHOTO_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif"}
VIDEO_EXTENSIONS = {".mp4", ".webm", ".mov", ".m4v", ".ogg"}
DEEZER_TRACK_API = "https://api.deezer.com/track/1927072347"
FEATURED_PHOTO_NAME = "WhatsApp Image 2026-12-23 at 23.36.44(3).jpeg"

app = FastAPI(
    title="Birthday Surprise API",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "HEAD", "OPTIONS"],
    allow_headers=["*"],
)

MEDIA_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/media", StaticFiles(directory=MEDIA_DIR, check_dir=True), name="media")
app.mount("/static", StaticFiles(directory=BASE_DIR / "static"), name="static")


def natural_sort_key(path: Path) -> list[object]:
    """Sort filenames naturally (for example, photo2 comes before photo10)."""
    return [
        (1, int(part)) if part.isdigit() else (0, part.lower())
        for part in re.split(r"(\d+)", path.name)
    ]


def media_files(extensions: set[str]) -> list[Path]:
    if not MEDIA_DIR.is_dir():
        return []
    return sorted(
        (
            path
            for path in MEDIA_DIR.iterdir()
            if path.is_file() and path.suffix.lower() in extensions
        ),
        key=natural_sort_key,
    )


def public_media_url(request: Request, filename: str) -> str:
    encoded_filename = quote(filename, safe="")
    return f"{str(request.base_url).rstrip('/')}/media/{encoded_filename}"


@app.get("/", include_in_schema=False)
def root() -> RedirectResponse:
    return RedirectResponse(url="/Mylove", status_code=308)


@app.get("/Mylove", include_in_schema=False)
def birthday_page() -> FileResponse:
    return FileResponse(BASE_DIR / "static" / "index.html")


@app.get("/MyLove", include_in_schema=False)
@app.get("/mylove", include_in_schema=False)
def legacy_birthday_page() -> RedirectResponse:
    return RedirectResponse(url="/Mylove", status_code=308)


@app.get("/api/birthday")
def get_birthday_data(request: Request) -> dict:
    photos = media_files(PHOTO_EXTENSIONS)
    photos.sort(key=lambda photo: photo.name != FEATURED_PHOTO_NAME)
    videos = media_files(VIDEO_EXTENSIONS)

    photo_captions = [
        "A moment worth remembering ✨",
        "Every smile tells our story 💕",
        "My favorite kind of memory 🌸",
        "Beautiful in every moment 💖",
        "A day to celebrate you 🎉",
    ]

    photo_items = [
        {
            "url": public_media_url(request, photo.name),
            "caption": photo_captions[index]
            if index < len(photo_captions)
            else f"A beautiful memory {index + 1} ✨",
        }
        for index, photo in enumerate(photos)
    ]
    video_items = [
        {"url": public_media_url(request, video.name), "title": "Our special memory"}
        for video in videos
    ]

    return {
        "name": "My Love",
        "headline": "Happy Birthday, Beautiful!",
        "message": (
            "Every moment with you is my favorite memory. Wishing the happiest "
            "birthday to the woman who brings so much joy, laughter, and love "
            "into my life."
        ),
        "song": {
            "title": "Birthday - Jay Dynamic",
            "preview_url": "/api/song-preview",
            "deezer_link": "https://www.deezer.com/track/1927072347",
        },
        "photos": photo_items,
        "videos": video_items,
        "video_url": video_items[0]["url"] if video_items else None,
        "secret_note": (
            "Get ready for a special birthday treat—tonight is all about "
            "celebrating you! I love you endlessly! 😘"
        ),
    }


@app.get("/api/song-preview", include_in_schema=False)
def get_song_preview() -> RedirectResponse:
    try:
        with urlopen(DEEZER_TRACK_API, timeout=5) as response:
            track = json.load(response)
    except (URLError, TimeoutError, json.JSONDecodeError) as error:
        raise HTTPException(
            status_code=503,
            detail="The birthday song preview is temporarily unavailable.",
        ) from error

    preview_url = track.get("preview") if isinstance(track, dict) else None
    parsed_preview = urlparse(preview_url) if isinstance(preview_url, str) else None
    if (
        parsed_preview is None
        or parsed_preview.scheme != "https"
        or parsed_preview.hostname != "cdnt-preview.dzcdn.net"
    ):
        raise HTTPException(
            status_code=503,
            detail="The birthday song preview is temporarily unavailable.",
        )

    return RedirectResponse(preview_url)
