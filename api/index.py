"""
Vercel Serverless Entry Point for BrailleVerse FastAPI application.
Vercel requires the ASGI app to be exposed as `app` in api/index.py.
"""
import sys
import os

# Make sure the project root (parent of 'api/') is on the path
# so that 'backend' package can be imported
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from backend.main import app  # re-export the FastAPI ASGI app