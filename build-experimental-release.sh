#!/bin/bash

echo "Building"
npm run build-experimental2
echo "Moving files"
rm docs/experimental2/browser/main-*.js
rm docs/experimental2/browser/styles-*.css
cp -rf build/browser/* docs/experimental2/browser/