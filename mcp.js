import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createExitMcp } from './lib/mcp.js';

await createExitMcp().connect(new StdioServerTransport());
