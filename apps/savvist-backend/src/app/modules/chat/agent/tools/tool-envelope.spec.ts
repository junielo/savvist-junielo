import { wrapEnvelope, errorEnvelope, ToolEnvelope } from './tool-envelope';

describe('Tool Envelope', () => {
  it('wraps success data into correct envelope structure', () => {
    const data = { foo: 'bar' };
    const envelope = wrapEnvelope(data, { stale: false, truncated: false, notes: 'test' });
    
    expect(envelope).toEqual({
      ok: true,
      data: { foo: 'bar' },
      asOf: expect.any(String),
      stale: false,
      truncated: false,
      notes: 'test',
    });
  });

  it('wraps error into error envelope structure', () => {
    const envelope = errorEnvelope('Something went wrong');
    
    expect(envelope).toEqual({
      ok: false,
      error: 'Something went wrong',
    });
  });
});
