import type {
  IDataObject,
  IExecuteFunctions,
  IHttpRequestMethods,
  IHttpRequestOptions,
  ILoadOptionsFunctions,
  INodeExecutionData,
  INodePropertyOptions,
  INodeType,
  INodeTypeDescription,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

type Context = IExecuteFunctions | ILoadOptionsFunctions;

// One call to the Post0 public API (https://post0.ai/developers).
async function post0Request(
  this: Context,
  method: IHttpRequestMethods,
  path: string,
  options: Partial<IHttpRequestOptions> = {}
) {
  const credentials = await this.getCredentials('post0Api');
  const baseUrl = String(credentials.baseUrl || 'https://post0.ai/api').replace(
    /\/$/,
    ''
  );
  return this.helpers.httpRequestWithAuthentication.call(this, 'post0Api', {
    method,
    url: `${baseUrl}/public/v1${path}`,
    json: true,
    ...options,
  });
}

export class Post0 implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'Post0',
    name: 'post0',
    icon: 'file:post0.svg',
    group: ['output'],
    version: 1,
    subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
    description:
      'Schedule and publish posts to TikTok, Instagram, YouTube, Facebook, Threads, LinkedIn, X and Pinterest',
    defaults: { name: 'Post0' },
    inputs: ['main'],
    outputs: ['main'],
    credentials: [{ name: 'post0Api', required: true }],
    properties: [
      {
        displayName: 'Resource',
        name: 'resource',
        type: 'options',
        noDataExpression: true,
        options: [
          { name: 'Post', value: 'post' },
          { name: 'Channel', value: 'channel' },
          { name: 'Media', value: 'media' },
        ],
        default: 'post',
      },
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['post'] } },
        options: [
          {
            name: 'Create',
            value: 'create',
            action: 'Create a post',
            description: 'Draft, schedule or publish a post on one or more channels',
          },
          {
            name: 'Get Many',
            value: 'getAll',
            action: 'Get many posts',
            description: 'List posts in a date range',
          },
          {
            name: 'Delete',
            value: 'delete',
            action: 'Delete a post',
            description: 'Delete a post and the rest of its group',
          },
        ],
        default: 'create',
      },
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['channel'] } },
        options: [
          {
            name: 'Get Many',
            value: 'getAll',
            action: 'Get many channels',
            description: 'List the connected channels',
          },
        ],
        default: 'getAll',
      },
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['media'] } },
        options: [
          {
            name: 'Upload From URL',
            value: 'uploadFromUrl',
            action: 'Upload media from a URL',
          },
          {
            name: 'Upload Binary',
            value: 'upload',
            action: 'Upload media from binary data',
          },
        ],
        default: 'uploadFromUrl',
      },

      // Post > Create
      {
        displayName: 'Channel Names or IDs',
        name: 'channels',
        type: 'multiOptions',
        typeOptions: { loadOptionsMethod: 'getChannels' },
        required: true,
        default: [],
        displayOptions: { show: { resource: ['post'], operation: ['create'] } },
        description:
          'Where the post goes. Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
      },
      {
        displayName: 'Text',
        name: 'content',
        type: 'string',
        typeOptions: { rows: 4 },
        default: '',
        displayOptions: { show: { resource: ['post'], operation: ['create'] } },
      },
      {
        displayName: 'When',
        name: 'type',
        type: 'options',
        options: [
          { name: 'Save as Draft', value: 'draft' },
          { name: 'Schedule', value: 'schedule' },
          { name: 'Publish Now', value: 'now' },
        ],
        default: 'draft',
        displayOptions: { show: { resource: ['post'], operation: ['create'] } },
      },
      {
        displayName: 'Date',
        name: 'date',
        type: 'dateTime',
        default: '',
        required: true,
        displayOptions: {
          show: { resource: ['post'], operation: ['create'], type: ['schedule'] },
        },
      },
      {
        displayName: 'Media URLs',
        name: 'mediaUrls',
        type: 'string',
        default: '',
        placeholder: 'https://example.com/video.mp4',
        description:
          'Public image or video links, separated by commas. Post0 copies each one before posting.',
        displayOptions: { show: { resource: ['post'], operation: ['create'] } },
      },
      {
        displayName: 'Platform Settings (JSON)',
        name: 'settings',
        type: 'json',
        default: '{}',
        description:
          'Settings sent with every channel, for example {"post_type": "post"} for Instagram (required there) or {"title": "My video"} for YouTube. If a channel needs a setting you left out, the error names it.',
        displayOptions: { show: { resource: ['post'], operation: ['create'] } },
      },

      // Post > Get Many
      {
        displayName: 'From',
        name: 'startDate',
        type: 'dateTime',
        default: '',
        required: true,
        displayOptions: { show: { resource: ['post'], operation: ['getAll'] } },
      },
      {
        displayName: 'Until',
        name: 'endDate',
        type: 'dateTime',
        default: '',
        required: true,
        displayOptions: { show: { resource: ['post'], operation: ['getAll'] } },
      },

      // Post > Delete
      {
        displayName: 'Post ID',
        name: 'postId',
        type: 'string',
        default: '',
        required: true,
        displayOptions: { show: { resource: ['post'], operation: ['delete'] } },
      },

      // Media
      {
        displayName: 'URL',
        name: 'url',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: { resource: ['media'], operation: ['uploadFromUrl'] },
        },
      },
      {
        displayName: 'Input Binary Field',
        name: 'binaryPropertyName',
        type: 'string',
        default: 'data',
        required: true,
        displayOptions: { show: { resource: ['media'], operation: ['upload'] } },
      },
    ],
  };

  methods = {
    loadOptions: {
      async getChannels(
        this: ILoadOptionsFunctions
      ): Promise<INodePropertyOptions[]> {
        const channels = (await post0Request.call(
          this,
          'GET',
          '/integrations'
        )) as IDataObject[];
        return channels
          .filter((channel) => !channel.disabled)
          .map((channel) => ({
            name: `${channel.name} (${channel.identifier})`,
            value: channel.id as string,
          }));
      },
    },
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const output: INodeExecutionData[] = [];

    for (let i = 0; i < items.length; i++) {
      const resource = this.getNodeParameter('resource', i) as string;
      const operation = this.getNodeParameter('operation', i) as string;
      let result: IDataObject | IDataObject[];

      if (resource === 'channel') {
        result = await post0Request.call(this, 'GET', '/integrations');
      } else if (resource === 'media' && operation === 'uploadFromUrl') {
        result = await post0Request.call(this, 'POST', '/upload-from-url', {
          body: { url: this.getNodeParameter('url', i) },
        });
      } else if (resource === 'media') {
        const field = this.getNodeParameter('binaryPropertyName', i) as string;
        const binary = this.helpers.assertBinaryData(i, field);
        const buffer = await this.helpers.getBinaryDataBuffer(i, field);
        const form = new FormData();
        form.append(
          'file',
          new Blob([buffer], { type: binary.mimeType }),
          binary.fileName || 'upload'
        );
        result = await post0Request.call(this, 'POST', '/upload', {
          body: form,
          json: false,
        });
        if (typeof result === 'string') {
          result = JSON.parse(result);
        }
      } else if (operation === 'getAll') {
        const response = await post0Request.call(this, 'GET', '/posts', {
          qs: {
            startDate: new Date(
              this.getNodeParameter('startDate', i) as string
            ).toISOString(),
            endDate: new Date(
              this.getNodeParameter('endDate', i) as string
            ).toISOString(),
          },
        });
        result = response.posts;
      } else if (operation === 'delete') {
        result = await post0Request.call(
          this,
          'DELETE',
          `/posts/${this.getNodeParameter('postId', i)}`
        );
      } else {
        const channels = this.getNodeParameter('channels', i) as string[];
        const type = this.getNodeParameter('type', i) as string;
        const rawSettings = this.getNodeParameter('settings', i, '{}');
        let settings: IDataObject;
        try {
          settings =
            typeof rawSettings === 'string'
              ? JSON.parse(rawSettings || '{}')
              : (rawSettings as IDataObject);
        } catch {
          throw new NodeOperationError(
            this.getNode(),
            'Platform Settings must be valid JSON',
            { itemIndex: i }
          );
        }
        const image: IDataObject[] = [];
        const urls = (this.getNodeParameter('mediaUrls', i) as string)
          .split(',')
          .map((url) => url.trim())
          .filter(Boolean);
        for (const url of urls) {
          const media = await post0Request.call(this, 'POST', '/upload-from-url', {
            body: { url },
          });
          image.push({ id: media.id, path: media.path });
        }
        const date =
          type === 'schedule'
            ? new Date(this.getNodeParameter('date', i) as string)
            : new Date();
        result = await post0Request.call(this, 'POST', '/posts', {
          body: {
            type,
            date: date.toISOString(),
            shortLink: false,
            tags: [],
            posts: channels.map((id) => ({
              integration: { id },
              value: [
                { content: this.getNodeParameter('content', i), image },
              ],
              settings,
            })),
          },
        });
      }

      for (const entry of Array.isArray(result) ? result : [result ?? {}]) {
        output.push({ json: entry, pairedItem: { item: i } });
      }
    }

    return [output];
  }
}
