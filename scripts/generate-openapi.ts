import { writeFile } from 'node:fs/promises';
import { openApiDocument } from './openapi-document.ts';

await writeFile('api/openapi.yaml', await openApiDocument());
