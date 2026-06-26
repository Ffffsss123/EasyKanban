import {
  appendRichDescriptionImage,
  appendRichDescriptionLink,
  appendRichDescriptionTemplate,
  applyRichDescriptionImageToRange,
  applyRichDescriptionLinkToRange,
  applyRichDescriptionTemplateEdit,
  applyRichDescriptionTemplateToRange,
  buildRichDescriptionFromMarkdown,
  descriptionDraftFromStored,
  insertRichDescriptionSnippetEdit,
  insertRichDescriptionSnippetAtRange,
} from '@/lib/rich-description';

describe('rich description helpers', () => {
  it('serializes markdown-like content into structured json and plain text', () => {
    const richDescription = buildRichDescriptionFromMarkdown(`## Launch summary

- Tighten auth handoff
- Stabilize board updates

- [ ] Ship release notes
- [x] Confirm stakeholder review

> External viewers only see sanitized progress`);

    expect(richDescription.descriptionText).toContain('Launch summary');
    expect(richDescription.descriptionText).toContain('- Tighten auth handoff');
    expect(richDescription.descriptionText).toContain('- [x] Confirm stakeholder review');

    const parsed = JSON.parse(richDescription.descriptionJSON) as {
      type: string;
      content: { type: string }[];
    };
    expect(parsed.type).toBe('doc');
    expect(parsed.content.map((node) => node.type)).toEqual(['heading', 'bulletList', 'taskList', 'blockquote']);
  });

  it('round-trips markdown images through structured storage', () => {
    const initial = buildRichDescriptionFromMarkdown(`## Delivery

![Launch board](https://example.com/launch-board.png)

> Check external sharing`);

    expect(initial.descriptionText).toContain('[Image] Launch board');

    const parsed = JSON.parse(initial.descriptionJSON) as {
      type: string;
      content: { type: string }[];
    };
    expect(parsed.content.map((node) => node.type)).toEqual([
      'heading',
      'image',
      'blockquote',
    ]);
    expect(descriptionDraftFromStored(initial.descriptionJSON, initial.descriptionText)).toBe(`## Delivery

![Launch board](https://example.com/launch-board.png)

> Check external sharing`);
  });

  it('round-trips ordered lists through structured storage', () => {
    const initial = buildRichDescriptionFromMarkdown(`> Rollout plan

1. Prepare migration
2. Verify release checklist`);

    expect(initial.descriptionText).toContain('1. Prepare migration');

    const parsed = JSON.parse(initial.descriptionJSON) as {
      type: string;
      content: { type: string }[];
    };
    expect(parsed.content.map((node) => node.type)).toEqual([
      'blockquote',
      'orderedList',
    ]);
    expect(descriptionDraftFromStored(initial.descriptionJSON, initial.descriptionText)).toBe(`> Rollout plan

1. Prepare migration
2. Verify release checklist`);
  });

  it('round-trips links through structured storage', () => {
    const initial = buildRichDescriptionFromMarkdown(`## References

[Release checklist](https://example.com/checklist)`);

    expect(initial.descriptionText).toContain(
      'Release checklist https://example.com/checklist',
    );

    const parsed = JSON.parse(initial.descriptionJSON) as {
      type: string;
      content: { type: string }[];
    };
    expect(parsed.content.map((node) => node.type)).toEqual(['heading', 'link']);
    expect(descriptionDraftFromStored(initial.descriptionJSON, initial.descriptionText)).toBe(`## References

[Release checklist](https://example.com/checklist)`);
  });

  it('round-trips stored json back into an editable draft', () => {
    const initial = buildRichDescriptionFromMarkdown(`## Delivery

- Keep mobile-first flow

> Check external sharing`);

    expect(descriptionDraftFromStored(initial.descriptionJSON, initial.descriptionText)).toBe(`## Delivery

- Keep mobile-first flow

> Check external sharing`);
  });

  it('appends structured templates without breaking spacing', () => {
    const nextDraft = appendRichDescriptionTemplate('Intro paragraph', 'checklist');

    expect(nextDraft).toBe(`Intro paragraph

- [ ] Follow-up action
- [x] Confirmed decision`);
  });

  it('appends image snippets without breaking spacing', () => {
    const nextDraft = appendRichDescriptionImage(
      'Intro paragraph',
      'https://example.com/launch-board.png',
      'Launch board',
    );

    expect(nextDraft).toBe(`Intro paragraph

![Launch board](https://example.com/launch-board.png)`);
  });

  it('appends link snippets without breaking spacing', () => {
    const nextDraft = appendRichDescriptionLink(
      'Intro paragraph',
      'Release checklist',
      'https://example.com/checklist',
    );

    expect(nextDraft).toBe(`Intro paragraph

[Release checklist](https://example.com/checklist)`);
  });

  it('appends ordered-list snippets without breaking spacing', () => {
    const nextDraft = appendRichDescriptionTemplate(
      'Intro paragraph',
      'ordered_list',
    );

    expect(nextDraft).toBe(`Intro paragraph

1. First step
2. Second step`);
  });

  it('applies templates to selected single-line text', () => {
    const draft = 'Intro\nSelected text\nOutro';
    const start = draft.indexOf('Selected text');
    const end = start + 'Selected text'.length;

    expect(
      applyRichDescriptionTemplateToRange(draft, 'heading', { start, end }),
    ).toBe('Intro\n## Selected text\nOutro');
  });

  it('applies templates to selected multi-line text', () => {
    const draft = 'Intro\nAlpha\nBeta\n\nOutro';
    const start = draft.indexOf('Alpha');
    const end = draft.indexOf('\n\nOutro');

    expect(
      applyRichDescriptionTemplateToRange(draft, 'ordered_list', {
        start,
        end,
      }),
    ).toBe('Intro\n1. Alpha\n2. Beta\n\nOutro');
    expect(
      applyRichDescriptionTemplateToRange(draft, 'checklist', { start, end }),
    ).toBe('Intro\n- [ ] Alpha\n- [ ] Beta\n\nOutro');
  });

  it('inserts snippets at a collapsed cursor selection', () => {
    expect(
      insertRichDescriptionSnippetAtRange('Intro paragraph', '## Section title', {
        start: 0,
        end: 0,
      }),
    ).toBe(`## Section title

Intro paragraph`);

    const middleDraft = 'Intro paragraph\n\nFinal note';
    expect(
      insertRichDescriptionSnippetAtRange(middleDraft, '## Section title', {
        start: 'Intro paragraph'.length,
        end: 'Intro paragraph'.length,
      }),
    ).toBe(`Intro paragraph

## Section title

Final note`);

    expect(
      insertRichDescriptionSnippetAtRange('Intro paragraph', '## Section title', {
        start: 'Intro paragraph'.length,
        end: 'Intro paragraph'.length,
      }),
    ).toBe(`Intro paragraph

## Section title`);
  });

  it('returns the next cursor after inserted snippets', () => {
    const first = insertRichDescriptionSnippetEdit('', '## Section title', {
      start: 0,
      end: 0,
    });
    const second = insertRichDescriptionSnippetEdit(
      first.value,
      '- Key outcome\n- Constraint',
      first.selection,
    );
    const third = applyRichDescriptionTemplateEdit(
      second.value,
      'ordered_list',
      second.selection,
    );

    expect(third.value).toBe(`## Section title

- Key outcome
- Constraint

1. First step
2. Second step`);
    expect(third.selection).toEqual({
      start: third.value.length,
      end: third.value.length,
    });
  });

  it('replaces selected text with link and image snippets', () => {
    const draft = 'Read checklist today';
    const start = draft.indexOf('checklist');
    const end = start + 'checklist'.length;

    expect(
      applyRichDescriptionLinkToRange(
        draft,
        'Release checklist',
        'https://example.com/checklist',
        { start, end },
      ),
    ).toBe('Read [Release checklist](https://example.com/checklist) today');
    expect(
      applyRichDescriptionImageToRange(
        draft,
        'https://example.com/image.png',
        'Launch image',
        { start, end },
      ),
    ).toBe('Read ![Launch image](https://example.com/image.png) today');
  });
});
