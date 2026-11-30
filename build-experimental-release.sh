#!/bin/bash

echo "Building"
npm run build-experimental2
echo "Moving files"
rm docs/experimental2/main-*.js
rm docs/experimental2/styles-*.css
cp -rf build/browser/* docs/experimental2/browser/