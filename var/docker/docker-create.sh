#!/usr/bin/env bash

docker kill post0 || true 
docker rm post0 || true 
docker create --name post0 -p 3000:3000 -p 4200:4200 localhost/post0
