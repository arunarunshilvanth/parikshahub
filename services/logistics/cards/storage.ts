import "dotenv/config";
import { S3Client, CreateBucketCommand, HeadBucketCommand, GetObjectCommand,
  PutObjectCommand, ListObjectsV2Command, HeadObjectCommand } from "@aws-sdk/client-s3";

const Bucket = "parikshahub-private";
const accessKeyId = process.env.PH_STORAGE_USER;
const secretAccessKey = process.env.PH_STORAGE_PASSWORD;
if (!accessKeyId || !secretAccessKey) throw Error("Run cards/setup.mjs once");
const client = new S3Client({
  region:"us-east-1", endpoint:process.env.PH_STORAGE_URL ?? "http://127.0.0.1:9010",
  forcePathStyle:true, credentials:{accessKeyId, secretAccessKey},
  requestChecksumCalculation:"WHEN_REQUIRED"
});
const status = (e: unknown) => (e as { $metadata?: {httpStatusCode?:number} })?.$metadata?.httpStatusCode;

export async function ensureBucket() {
  try { await client.send(new HeadBucketCommand({Bucket})); }
  catch (err) {
    if (status(err)!==404) throw err;
    try { await client.send(new CreateBucketCommand({Bucket})); }
    catch (e) { if (status(e)!==409) throw e; }
  }
}
export async function exists(Key:string) {
  try { await client.send(new HeadObjectCommand({Bucket,Key})); return true; }
  catch (e) { if (status(e)===404) return false; throw e; }
}
export async function saveOnce(Key:string, Body:Uint8Array, ContentType:string) {
  try { await client.send(new PutObjectCommand({Bucket,Key,Body,ContentType,IfNoneMatch:"*"})); }
  catch (e) { if (status(e)!==412) throw e; }
}
export async function read(Key:string) {
  const result = await client.send(new GetObjectCommand({Bucket,Key}));
  if (!result.Body) throw Error("Empty object");
  return result.Body.transformToByteArray();
}
export async function list(Prefix:string) {
  const result = await client.send(new ListObjectsV2Command({Bucket,Prefix}));
  return (result.Contents ?? []).map(o=>o.Key).sort();
}
