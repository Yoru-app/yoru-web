import { c as defineEventHandler } from '../../_/nitro.mjs';
import { p as pageMetadata } from '../../_/metadata.mjs';
import 'node:http';
import 'node:https';
import 'node:events';
import 'node:buffer';
import 'node:fs';
import 'node:path';
import 'node:crypto';
import 'node:url';
import 'node:module';

const index_get = defineEventHandler(pageMetadata);

export { index_get as default };
//# sourceMappingURL=index.get.mjs.map
