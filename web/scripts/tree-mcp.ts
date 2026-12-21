// No network listener, database, filesystem tool, secrets or album lookup.
// Neither the evidence nor the tool can authorize a write.
import { McpServer } from '@modelcontextprotocol/server'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { draftSchema, planDraft } from '../lib/tree-draft'
import { photoDraft, photoDraftSchema } from '../lib/photo-draft'
import { InputError } from '../lib/model'

serveStdio(() => {
  const server = new McpServer({ name: 'lifestory-tree', version: '1.0.0' })
  server.registerTool(
    'draft_family_tree',
    {
      title: 'Prepare family relationships for review',
      description:
        'Use only relationships the person explicitly described. Ask about uncertain names and ties. Each link reads "from is a parent, sibling or partner of to". Use distinct display names for namesakes. Return this JSON to the owner for Edit tree → Review a draft. This tool cannot read or change an album.',
      inputSchema: draftSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    (draft) => {
      try {
        const { additions } = planDraft(draft)
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({ links: additions }, null, 2),
            },
          ],
        }
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text:
                error instanceof InputError
                  ? error.message
                  : 'Check the proposed relationships.',
            },
          ],
        }
      }
    },
  )
  server.registerTool(
    'draft_photo_metadata',
    {
      title: 'Prepare photo details and flag one open question',
      description:
        'Use only details supplied for this photo. Quote the evidence for each proposal. Include all human edits, deliberate blanks and dismissed fields in preserve. Offer draft fields together as editable machine text. Only raise question if present and useful. Keep suggestions as optional source details. Keep when the photo was taken separate from when it was scanned or rephotographed. Use copy for a known copy record, file for a filesystem timestamp. Preserve uncertain wording and conflicting accounts. A person mentioned in a story might be absent from the photo. Never identify a face, infer a permission, or treat a draft as a saved edit. This tool has no album access.',
      inputSchema: photoDraftSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    (input) => ({
      content: [
        { type: 'text', text: JSON.stringify(photoDraft(input), null, 2) },
      ],
    }),
  )
  return server
})
