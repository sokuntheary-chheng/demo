import { describe, expect, it, jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import type { CreateFeedback } from '@where2open/contracts';
import { FeedbackService } from './feedback.service.js';

const OWNER = 'owner@example.test';
const input: CreateFeedback = { topic: 'feature', rating: 4, message: 'Please add rent data', email: 'visitor@example.test' };

function service(env: Record<string, string>, reply: () => Promise<Response>) {
  const svc = new FeedbackService(new ConfigService(env));
  const fetchMock = jest.fn((_url: string, _init: RequestInit) => reply());
  svc.fetchImpl = fetchMock as unknown as typeof fetch;
  return { svc, fetchMock };
}

const configured = { RESEND_API_KEY: 'key', FEEDBACK_TO_EMAIL: OWNER };
const ok = () => Promise.resolve(new Response('{}', { status: 200 }));

describe('FeedbackService', () => {
  it('sends the message to the configured address with the visitor as reply-to', async () => {
    const { svc, fetchMock } = service(configured, ok);
    await svc.submit(input);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetchMock.mock.calls[0]![1].body as string);
    expect(body.to).toEqual([OWNER]);
    expect(body.reply_to).toBe('visitor@example.test');
    expect(body.subject).toBe('Where2Open feedback: Feature request (4/5)');
    expect(body.text).toContain('Please add rent data');
  });

  it('omits reply_to and rating when they are not given', async () => {
    const { svc, fetchMock } = service(configured, ok);
    await svc.submit({ topic: 'other', message: 'Hello there' });
    const body = JSON.parse(fetchMock.mock.calls[0]![1].body as string);
    expect(body.reply_to).toBeUndefined();
    expect(body.subject).toBe('Where2Open feedback: Other');
  });

  it('says feedback is unavailable when the mail settings are missing, without naming them to the caller', async () => {
    const { svc, fetchMock } = service({}, ok);
    await expect(svc.submit(input)).rejects.toMatchObject({ status: 503 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports a failure when the provider answers with an error', async () => {
    const { svc } = service(configured, () => Promise.resolve(new Response('{}', { status: 500 })));
    await expect(svc.submit(input)).rejects.toMatchObject({ status: 502 });
  });

  it('reports a failure when the provider cannot be reached, and the error never contains the owner address', async () => {
    const { svc } = service(configured, () => Promise.reject(new Error(`connect ECONNREFUSED ${OWNER}`)));
    const error = await svc.submit(input).catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 502 });
    expect(JSON.stringify((error as { getResponse(): unknown }).getResponse())).not.toContain(OWNER);
  });

  it('drops a honeypot submission without sending anything', async () => {
    const { svc, fetchMock } = service(configured, ok);
    await svc.submit({ ...input, website: 'http://spam.test' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
