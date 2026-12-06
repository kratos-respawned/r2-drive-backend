import z from "zod";

export const convertBytesToKB = (bytes: number) => {
  return Math.ceil(bytes / 1024);
};

// "/" would corrupt the path tree, since paths are built as "<parentPath>/<name>"
export const fileNameValidator = z
  .string()
  .trim()
  .min(1, "Name is required")
  .max(255)
  .refine((name) => !name.includes("/"), "Name cannot contain '/'");

// folder names may arrive with a trailing slash (e.g. "Vacation 2024/"); strip it,
// then apply the same rules as file names — case, spaces, and unicode are preserved
// so mirrored library paths match the client's relPaths byte-for-byte
export const folderNameValidator = z
  .string()
  .trim()
  .transform((name) => name.replace(/\/+$/, ""))
  .pipe(fileNameValidator);

export const parentPathValidator = z
  .string()
  .max(4000)
  .transform((path) => path.replace(/\/+$/, ""))
  .refine((path) => !path.startsWith("/"), "parentPath cannot start with '/'");

// R2's limits for a single PUT and for a multipart object
const MAX_FILE_BYTES = 5 * 1024 ** 3;
const MAX_MULTIPART_BYTES = 5 * 1024 ** 4;
const MAX_THUMBNAIL_BYTES = 10 * 1024 * 1024;
const fileSizeValidator = z.number().int().min(0).max(MAX_FILE_BYTES);

export const thumbnailValidator = z.object({
  size: z.number().int().min(0).max(MAX_THUMBNAIL_BYTES),
  contentType: z.string(),
});
export const uploadUrlValidator = z.object({
  name: fileNameValidator,
  contentType: z.string(),
  size: fileSizeValidator,
  thumbnail: thumbnailValidator.optional().nullable(),
  parentPath: parentPathValidator.optional().default(""),
});

export const createFileValidator = z.object({
  key: z.string(),
  name: fileNameValidator,
  contentType: z.string(),
  // ignored: the charged size comes from the upload request reserved at presign time
  size: z.number().int().min(0).max(MAX_MULTIPART_BYTES).optional(),
  parentPath: parentPathValidator.optional().default(""),
  thumbnail: z.string().nullable().optional(),
  enc: z.union([z.literal(0), z.literal(1)]).default(0),
});
// bulk-sync variants: one request replaces up to 100 presign/commit round trips
export const uploadUrlsValidator = z.object({
  items: z.array(uploadUrlValidator).min(1).max(100),
});
export const batchCommitValidator = z.object({
  items: z.array(createFileValidator).min(1).max(100),
});

export const startMultipartValidator = uploadUrlValidator.extend({
  size: z.number().int().min(1).max(MAX_MULTIPART_BYTES),
});
export const partUrlsValidator = z.object({
  partNumbers: z.array(z.number().int().min(1).max(10_000)).min(1).max(32),
});
export const completeMultipartValidator = z.object({
  parts: z
    .array(z.object({ partNumber: z.number().int().min(1).max(10_000), etag: z.string().min(1) }))
    .min(1)
    .max(10_000),
});

export const getThumbnailValidator = z.object({
  id: z.string(),
});
export const deleteFileValidator = z.object({
  id: z.string().transform(Number),
});

export const updateFileValidator = z.object({
  name: fileNameValidator,
  parentPath: parentPathValidator,
});

export const createFolderValidator = z.object({
  name: folderNameValidator,
  parentPath: parentPathValidator,
});
