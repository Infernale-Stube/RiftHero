import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { runMultiSearch } from '../../services/multisearchService';

function normalizeSummonersList(input: string[] | string | undefined): string[] {
  if (!input) return [];
  if (Array.isArray(input)) {
    return input.map((s) => String(s).trim()).filter(Boolean);
  }
  return String(input)
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function multisearchRoutes(fastify: FastifyInstance) {
  fastify.post(
    '/multisearch',
    async (
      request: FastifyRequest<{
        Body: {
          region?: string;
          summoners?: string[] | string;
          queue?: string;
        };
      }>,
      reply: FastifyReply
    ) => {
      const { region = 'euw', summoners, queue = 'all' } = request.body || {};
      const entries = normalizeSummonersList(summoners);

      if (entries.length === 0) {
        return reply.status(400).send({
          error: 'Bad Request',
          message: 'Please provide at least one summoner Riot ID.',
        });
      }

      return await runMultiSearch(region, entries, queue);
    }
  );

  fastify.get(
    '/multisearch',
    async (
      request: FastifyRequest<{
        Querystring: {
          region?: string;
          summoners?: string;
          queue?: string;
        };
      }>,
      reply: FastifyReply
    ) => {
      const { region = 'euw', summoners, queue = 'all' } = request.query || {};
      const entries = normalizeSummonersList(summoners);

      if (entries.length === 0) {
        return reply.status(400).send({
          error: 'Bad Request',
          message: 'Please provide at least one summoner Riot ID.',
        });
      }

      return await runMultiSearch(region, entries, queue);
    }
  );
}
