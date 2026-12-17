import { v2 as cloudinary } from 'cloudinary';
import { CloudinaryStorage } from 'multer-storage-cloudinary';
import multer from 'multer';
import { config } from '../config/env.js';
import { BadRequestError } from '../errors/index.js';

cloudinary.config({
  cloud_name: config.cloudinary.cloudName,
  api_key: config.cloudinary.apiKey,
  api_secret: config.cloudinary.apiSecret,
});

const IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const DOCUMENT_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const createMimeFilter = (allowedMimes, label) => (req, file, cb) => {
  if (allowedMimes.has(file.mimetype)) {
    return cb(null, true);
  }
  return cb(new BadRequestError(`Unsupported file type for ${label}: ${file.mimetype}`));
};

const imageStorage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: 'school_erp',
    allowed_formats: ['jpg', 'png', 'jpeg', 'webp'],
    resource_type: 'image',
  },
});

const documentStorage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: 'school_erp',
    allowed_formats: ['jpg', 'png', 'jpeg', 'webp', 'pdf', 'doc', 'docx'],
    resource_type: 'auto',
  },
});

const uploadImage = multer({
  storage: imageStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: createMimeFilter(IMAGE_MIME_TYPES, 'image upload'),
});

const uploadDocument = multer({
  storage: documentStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: createMimeFilter(DOCUMENT_MIME_TYPES, 'document upload'),
});

const upload = uploadDocument;

const cleanupUploadedFiles = async (req) => {
  const files = [];
  if (req?.file) files.push(req.file);
  if (Array.isArray(req?.files)) {
    files.push(...req.files);
  } else if (req?.files && typeof req.files === 'object') {
    for (const arr of Object.values(req.files)) {
      if (Array.isArray(arr)) files.push(...arr);
    }
  }
  for (const file of files) {
    if (file?.filename) {
      cloudinary.uploader.destroy(file.filename).catch(() => {});
    }
  }
};

export { cloudinary, upload, uploadImage, uploadDocument, cleanupUploadedFiles };
