"""
BrailleVerse — Bidirectional Braille Translator & Educational Suite
One-Click Launch Script
"""

import sys
import os
import webbrowser
import threading
import time
import uvicorn

PORT = 8000
HOST = "127.0.0.1"
URL = f"http://{HOST}:{PORT}"


def open_browser():
    """Wait for the server to spin up and launch the default web browser."""
    time.sleep(1.2)
    print(f"\n[BrailleVerse] Opening application in your web browser: {URL}")
    webbrowser.open(URL)


def print_banner():
    banner = f"""
========================================================================
   ____             _ _ _     _    _                     
  |  _ \           (_) | |   \ \  / /                     
  | |_) |_ __ __ _  _| | | ___ \ \/ / ___ _ __ ___  ___   
  |  _ <| '__/ _` || | | |/ _ \ \  / / _ \ '__/ __|/ _ \  
  | |_) | | | (_| || | | |  __/  \ V /  __/ |  \__ \  __/  
  |____/|_|  \__,_||_|_|_|\___|   \_/ \___|_|  |___/\___|  
                                                           
  Bidirectional Translator & Educational Accessibility Suite
========================================================================
 * Web Interface : {URL}
 * Interactive API Docs : {URL}/docs
 * Perkins Brailler    : Available on tab 'Perkins Brailler'
 * Braille Chart       : Available on tab 'Braille Chart'
 * Practice Quiz       : Available on tab 'Quiz & Practice'
========================================================================
 Press Ctrl+C in this terminal to stop the server anytime.
"""
    print(banner)


def main():
    print_banner()

    # Launch browser in separate background thread
    threading.Thread(target=open_browser, daemon=True).start()

    # Start FastAPI server via uvicorn
    uvicorn.run("backend.main:app", host=HOST, port=PORT, reload=False, log_level="info")


if __name__ == "__main__":
    main()
