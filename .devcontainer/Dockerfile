FROM mcr.microsoft.com/devcontainers/base:noble
# Node and stable Rust are installed by the Features in devcontainer.json.
# No project files or host credentials are copied into the image.
USER root
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    build-essential ca-certificates clang cmake gh git gnupg jq libasound2-dev \
    libayatana-appindicator3-dev libclang-dev libdbus-1-dev libgtk-3-dev \
    libpipewire-0.3-dev librsvg2-dev libspa-0.2-dev libssl-dev libwebkit2gtk-4.1-dev \
    ninja-build pinentry-curses pkg-config unzip \
    && rm -rf /var/lib/apt/lists/*
USER vscode
