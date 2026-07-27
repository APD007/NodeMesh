const path = require("path");
const multer = require("multer");
const { uid } = require("../utils/uid");

//Uploads are served back from /static on the same origin as the API, so a file
//the browser is willing to treat as markup is a stored cross-site scripting
//vector. The previous configuration set neither a filter nor a size limit, so
//any file of any type and any size was accepted -- the seed data still
//contains a row whose img_src ends in ".cls", uploaded through the image
//field. Both the MIME type and the extension must now be an image, since
//either alone is trivially spoofed.
const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
]);
const ALLOWED_EXT = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp"]);

const MAX_BYTES = 5 * 1024 * 1024;

const storage = multer.diskStorage({
  destination: function (request, file, cb) {
    cb(null, process.env.FILE_PATH);
  },
  filename: function (request, file, cb) {
    //The original name was concatenated onto the id unsanitised, so a
    //caller-supplied name containing path separators could steer the write
    //outside FILE_PATH. Only the generated id and a normalised extension are
    //used now, and the original name is discarded.
    cb(null, uid() + path.extname(file.originalname).toLowerCase());
  },
});

function fileFilter(request, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_MIME.has(file.mimetype) || !ALLOWED_EXT.has(ext)) {
    return cb(new Error("Only JPEG, PNG, GIF and WebP images are accepted"));
  }
  return cb(null, true);
}

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: { fileSize: MAX_BYTES, files: 1 },
}).single("img_src");

function uploadFile(request, response, next) {
  upload(request, response, function (error) {
    if (error) {
      //A rejected upload is the caller's fault, so the reason is safe and
      //useful to return. Multer reports an oversized file with its own code.
      const message =
        error.code === "LIMIT_FILE_SIZE"
          ? "Image must be 5MB or smaller"
          : error.message;
      return response.status(400).json({
        success: false,
        error: message,
        results: null,
      });
    }
    return next();
  });
}

module.exports = uploadFile;
