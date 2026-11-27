#!/bin/bash

set -o xtrace

docker rmi localhost/post0 || true
docker build --target dist -t localhost/post0 -f Dockerfile.dev .
docker build --target devcontainer -t localhost/post0-devcontainer -f Dockerfile.dev .
