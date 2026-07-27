FROM node:22-alpine

WORKDIR /usr/src/app

# Copy manifests first so `npm ci` is only re-run when dependencies change,
# not on every source edit.
COPY package.json package-lock.json ./

# ci installs exactly what the lockfile pins, unlike install which may resolve
# to newer versions. --omit=dev leaves the test toolchain out of the image.
RUN npm ci --omit=dev

COPY . .

# Uploads land here; create it up front so the first upload does not fail on a
# missing directory.
RUN mkdir -p static/uploads && chown -R node:node /usr/src/app

# Drop out of root. The base image ships this unprivileged user.
USER node

EXPOSE 8000

# node directly, not npm start: npm would sit between the init system and the
# process and swallow the signals that stop the container cleanly. The start
# script also runs nodemon, which has no place in an image.
CMD ["node", "server.js"]
