export type JsonRpcId = string | number | null;

export interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: JsonRpcId;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: JsonRpcId;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

export interface McpToolContent {
  type: 'text';
  text: string;
}

export interface McpToolResult {
  content: McpToolContent[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

export interface McpToolDefinition {
  name: string;
  title?: string;
  description: string;
  inputSchema: Record<string, unknown>;
  _meta?: Record<string, unknown>;
  handler: (args: Record<string, unknown>) => Promise<McpToolResult>;
}

export interface McpResourceDefinition {
  uri: string;
  name: string;
  description?: string;
  mimeType: string;
  _meta?: Record<string, unknown>;
  read: () => Promise<string>;
}

export interface McpServerInfo {
  name: string;
  version: string;
  protocolVersion?: string;
}

const DEFAULT_PROTOCOL_VERSION = '2025-03-26';

export class McpStdioServer {
  private readonly tools = new Map<string, McpToolDefinition>();
  private readonly resources = new Map<string, McpResourceDefinition>();
  private readonly info: McpServerInfo;

  constructor(info: McpServerInfo) {
    this.info = info;
  }

  registerTool(tool: McpToolDefinition): void {
    this.tools.set(tool.name, tool);
  }

  registerResource(resource: McpResourceDefinition): void {
    this.resources.set(resource.uri, resource);
  }

  async handleMessage(msg: JsonRpcRequest): Promise<JsonRpcResponse | null> {
    const id = msg.id ?? null;
    const isNotification = msg.id === undefined;

    try {
      switch (msg.method) {
        case 'initialize': {
          const clientVersion =
            typeof msg.params?.protocolVersion === 'string'
              ? msg.params.protocolVersion
              : DEFAULT_PROTOCOL_VERSION;
          return {
            jsonrpc: '2.0',
            id,
            result: {
              protocolVersion: clientVersion,
              capabilities: {
                tools: {},
                resources: {},
              },
              serverInfo: {
                name: this.info.name,
                version: this.info.version,
              },
            },
          };
        }

        case 'notifications/initialized':
        case 'notifications/cancelled':
          return null;

        case 'ping':
          return { jsonrpc: '2.0', id, result: {} };

        case 'tools/list':
          return {
            jsonrpc: '2.0',
            id,
            result: {
              tools: Array.from(this.tools.values()).map((tool) => ({
                name: tool.name,
                ...(tool.title ? { title: tool.title } : {}),
                description: tool.description,
                inputSchema: tool.inputSchema,
                ...(tool._meta ? { _meta: tool._meta } : {}),
              })),
            },
          };

        case 'tools/call': {
          const toolName = msg.params?.name;
          if (typeof toolName !== 'string') {
            return {
              jsonrpc: '2.0',
              id,
              error: { code: -32602, message: 'Missing or invalid tool name.' },
            };
          }
          const tool = this.tools.get(toolName);
          if (!tool) {
            return {
              jsonrpc: '2.0',
              id,
              error: { code: -32601, message: `Unknown tool: ${toolName}` },
            };
          }
          const rawArgs = msg.params?.arguments;
          const args =
            rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs)
              ? (rawArgs as Record<string, unknown>)
              : {};
          const result = await tool.handler(args);
          return { jsonrpc: '2.0', id, result };
        }

        case 'resources/list':
          return {
            jsonrpc: '2.0',
            id,
            result: {
              resources: Array.from(this.resources.values()).map((res) => ({
                uri: res.uri,
                name: res.name,
                ...(res.description ? { description: res.description } : {}),
                mimeType: res.mimeType,
                ...(res._meta ? { _meta: res._meta } : {}),
              })),
            },
          };

        case 'resources/read': {
          const uri = msg.params?.uri;
          if (typeof uri !== 'string') {
            return {
              jsonrpc: '2.0',
              id,
              error: { code: -32602, message: 'Missing or invalid resource uri.' },
            };
          }
          const resource = this.resources.get(uri);
          if (!resource) {
            return {
              jsonrpc: '2.0',
              id,
              error: { code: -32002, message: `Resource not found: ${uri}` },
            };
          }
          const text = await resource.read();
          return {
            jsonrpc: '2.0',
            id,
            result: {
              contents: [
                {
                  uri: resource.uri,
                  mimeType: resource.mimeType,
                  text,
                  ...(resource._meta ? { _meta: resource._meta } : {}),
                },
              ],
            },
          };
        }

        default:
          if (isNotification) return null;
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32601, message: `Method not found: ${msg.method}` },
          };
      }
    } catch (error) {
      if (isNotification) return null;
      const message = error instanceof Error ? error.message : String(error);
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32603, message },
      };
    }
  }

  start(): void {
    let buffer = '';

    const writeResponse = (response: JsonRpcResponse): void => {
      process.stdout.write(`${JSON.stringify(response)}\n`);
    };

    const processLine = (line: string): void => {
      const trimmed = line.trim();
      if (!trimmed) return;
      let parsed: JsonRpcRequest;
      try {
        parsed = JSON.parse(trimmed) as JsonRpcRequest;
      } catch {
        writeResponse({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: 'Invalid JSON' },
        });
        return;
      }
      void this.handleMessage(parsed).then((res) => {
        if (res) writeResponse(res);
      });
    };

    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk: string) => {
      buffer += chunk;
      let newlineIndex = buffer.indexOf('\n');
      while (newlineIndex !== -1) {
        const line = buffer.slice(0, newlineIndex);
        buffer = buffer.slice(newlineIndex + 1);
        processLine(line);
        newlineIndex = buffer.indexOf('\n');
      }
    });

    process.stdin.on('end', () => {
      if (buffer.trim()) {
        processLine(buffer);
      }
    });
  }
}
