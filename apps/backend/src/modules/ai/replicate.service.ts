import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Replicate from 'replicate';

type ReplicateFileOutput = {
  url?: () => string;
};

export type ReplicateModel = `${string}/${string}` | `${string}/${string}:${string}`;

@Injectable()
export class ReplicateService {
  private readonly logger = new Logger(ReplicateService.name);
  private client: Replicate | null = null;

  constructor(private readonly config: ConfigService) {}

  private getClient(): Replicate {
    if (this.client) {
      return this.client;
    }

    // Try both flat env and nested config
    const token = this.config.get<string>('REPLICATE_API_TOKEN') || this.config.get<string>('ai.replicateApiToken');
    if (!token) {
      this.logger.warn('REPLICATE_API_TOKEN is not configured');
      throw new Error('REPLICATE_API_TOKEN is not configured');
    }

    this.client = new Replicate({ auth: token });
    return this.client;
  }

  async run<T = unknown>(model: ReplicateModel, input: Record<string, unknown>): Promise<T> {
    const client = this.getClient();
    this.logger.log(`Running Replicate model: ${model}`);
    return (await client.run(model, { input })) as T;
  }

  unwrapOutputUrl(output: unknown): string {
    if (!output) {
      throw new Error('Replicate output is empty');
    }

    if (Array.isArray(output)) {
      return this.unwrapOutputUrl(output[0]);
    }

    if (typeof output === 'string') {
      return output;
    }

    const fileOutput = output as ReplicateFileOutput;
    if (typeof fileOutput.url === 'function') {
      return fileOutput.url();
    }

    if (typeof (output as any).url === 'string') {
      return (output as any).url as string;
    }

    throw new Error('Unsupported Replicate output format');
  }
}
