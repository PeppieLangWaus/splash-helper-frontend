import { describe, expect, it } from 'vitest';
import { parseStepText } from './stepText';

describe('parseStepText', () => {
  it('leaves plain text as one segment', () => {
    expect(parseStepText('Walk north')).toEqual([{ kind: 'text', text: 'Walk north' }]);
  });

  it('turns bracketed text into tile markers', () => {
    expect(parseStepText('Stand on [1] then [NE]')).toEqual([
      { kind: 'text', text: 'Stand on ' },
      { kind: 'tile', text: '1' },
      { kind: 'text', text: ' then ' },
      { kind: 'tile', text: 'NE' },
    ]);
  });

  it('styles bold, italic and underlined runs', () => {
    expect(parseStepText('**a** *b* __c__')).toEqual([
      { kind: 'bold', children: [{ kind: 'text', text: 'a' }] },
      { kind: 'text', text: ' ' },
      { kind: 'italic', children: [{ kind: 'text', text: 'b' }] },
      { kind: 'text', text: ' ' },
      { kind: 'underline', children: [{ kind: 'text', text: 'c' }] },
    ]);
  });

  it('nests styles', () => {
    expect(parseStepText('**splash *twice* now**')).toEqual([
      {
        kind: 'bold',
        children: [{ kind: 'text', text: 'splash ' }, { kind: 'italic', children: [{ kind: 'text', text: 'twice' }] }, { kind: 'text', text: ' now' }],
      },
    ]);
  });

  it('keeps markers without a partner as plain text', () => {
    expect(parseStepText('2 * 3 and [open')).toEqual([{ kind: 'text', text: '2 * 3 and [open' }]);
  });
});
