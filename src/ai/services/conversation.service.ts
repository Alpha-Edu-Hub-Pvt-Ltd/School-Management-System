import { query } from '@/lib/db';

export interface SerializedAIMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  metadata?: any;
  createdAt: string;
}

export interface SerializedAIConversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messagesCount?: number;
  lastMessage?: string;
}

let aiTablesInitPromise: Promise<void> | null = null;

async function ensureAiConversationTables(): Promise<void> {
  if (!aiTablesInitPromise) {
    aiTablesInitPromise = (async () => {
      await query(`
        CREATE TABLE IF NOT EXISTS institutional_ai_conversations (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id TEXT NOT NULL,
          tenant_id TEXT,
          title VARCHAR(120) NOT NULL DEFAULT 'New Chat',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_ai_conv_user_tenant ON institutional_ai_conversations(user_id, tenant_id, updated_at DESC);

        CREATE TABLE IF NOT EXISTS institutional_ai_messages (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          conversation_id UUID NOT NULL REFERENCES institutional_ai_conversations(id) ON DELETE CASCADE,
          role VARCHAR(20) NOT NULL,
          content TEXT NOT NULL,
          metadata JSONB,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_ai_msg_conv ON institutional_ai_messages(conversation_id, created_at ASC);
      `);
    })().catch((err) => {
      aiTablesInitPromise = null;
      throw err;
    });
  }
  return aiTablesInitPromise;
}

export class ConversationService {
  static async createConversation(
    userId: string,
    tenantId: string | null,
    title = 'New Chat'
  ): Promise<SerializedAIConversation> {
    await ensureAiConversationTables();
    const rows = await query<{
      id: string;
      title: string;
      created_at: Date;
      updated_at: Date;
    }>(
      `INSERT INTO institutional_ai_conversations (user_id, tenant_id, title)
       VALUES ($1, $2, $3)
       RETURNING id, title, created_at, updated_at;`,
      [userId, tenantId, (title || 'New Chat').slice(0, 80)]
    );

    const conv = rows[0];
    return {
      id: conv.id,
      title: conv.title,
      createdAt: new Date(conv.created_at).toISOString(),
      updatedAt: new Date(conv.updated_at).toISOString(),
    };
  }

  static async listConversations(
    userId: string,
    tenantId: string | null,
    limit = 25
  ): Promise<SerializedAIConversation[]> {
    await ensureAiConversationTables();
    const safeLimit = Math.min(Math.max(Number(limit) || 25, 1), 50);

    const rows = await query<{
      id: string;
      title: string;
      created_at: Date;
      updated_at: Date;
      messages_count: number;
      last_message: string | null;
    }>(
      `SELECT c.id,
              c.title,
              c.created_at,
              c.updated_at,
              (SELECT COUNT(*)::int FROM institutional_ai_messages m WHERE m.conversation_id = c.id) AS messages_count,
              (SELECT m.content FROM institutional_ai_messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message
       FROM institutional_ai_conversations c
       WHERE c.user_id = $1
         AND ($2::text IS NULL OR c.tenant_id = $2)
       ORDER BY c.updated_at DESC
       LIMIT $3;`,
      [userId, tenantId, safeLimit]
    );

    return rows.map((c) => ({
      id: c.id,
      title: c.title,
      createdAt: new Date(c.created_at).toISOString(),
      updatedAt: new Date(c.updated_at).toISOString(),
      messagesCount: Number(c.messages_count || 0),
      lastMessage: c.last_message ? c.last_message.slice(0, 60) : undefined,
    }));
  }

  static async getConversationWithMessages(
    conversationId: string,
    userId: string,
    tenantId: string | null,
    messageLimit = 40
  ): Promise<{ conversation: SerializedAIConversation; messages: SerializedAIMessage[] }> {
    await ensureAiConversationTables();
    const convRows = await query<{
      id: string;
      title: string;
      created_at: Date;
      updated_at: Date;
    }>(
      `SELECT id, title, created_at, updated_at
       FROM institutional_ai_conversations
       WHERE id::text = $1
         AND user_id = $2
         AND ($3::text IS NULL OR tenant_id = $3)
       LIMIT 1;`,
      [conversationId, userId, tenantId]
    );

    const conversation = convRows[0];
    if (!conversation) {
      throw new Error('Conversation not found or access denied.');
    }

    const msgRows = await query<{
      id: string;
      role: string;
      content: string;
      metadata: any;
      created_at: Date;
    }>(
      `SELECT id, role, content, metadata, created_at
       FROM institutional_ai_messages
       WHERE conversation_id = $1
       ORDER BY created_at ASC
       LIMIT $2;`,
      [conversation.id, Math.min(Math.max(Number(messageLimit) || 40, 1), 100)]
    );

    return {
      conversation: {
        id: conversation.id,
        title: conversation.title,
        createdAt: new Date(conversation.created_at).toISOString(),
        updatedAt: new Date(conversation.updated_at).toISOString(),
      },
      messages: msgRows.map((m) => ({
        id: m.id,
        role: m.role as 'user' | 'assistant' | 'system',
        content: m.content,
        metadata: m.metadata,
        createdAt: new Date(m.created_at).toISOString(),
      })),
    };
  }

  static async renameConversation(
    conversationId: string,
    userId: string,
    tenantId: string | null,
    newTitle: string
  ): Promise<SerializedAIConversation> {
    await ensureAiConversationTables();
    const sanitizedTitle = (newTitle || 'Untitled Chat').trim().slice(0, 80);

    const rows = await query<{
      id: string;
      title: string;
      created_at: Date;
      updated_at: Date;
    }>(
      `UPDATE institutional_ai_conversations
       SET title = $1, updated_at = NOW()
       WHERE id::text = $2
         AND user_id = $3
         AND ($4::text IS NULL OR tenant_id = $4)
       RETURNING id, title, created_at, updated_at;`,
      [sanitizedTitle, conversationId, userId, tenantId]
    );

    const updated = rows[0];
    if (!updated) {
      throw new Error('Conversation not found or unauthorized.');
    }

    return {
      id: updated.id,
      title: updated.title,
      createdAt: new Date(updated.created_at).toISOString(),
      updatedAt: new Date(updated.updated_at).toISOString(),
    };
  }

  static async deleteConversation(
    conversationId: string,
    userId: string,
    tenantId: string | null
  ): Promise<{ success: boolean }> {
    await ensureAiConversationTables();
    const rows = await query<{ id: string }>(
      `DELETE FROM institutional_ai_conversations
       WHERE id::text = $1
         AND user_id = $2
         AND ($3::text IS NULL OR tenant_id = $3)
       RETURNING id;`,
      [conversationId, userId, tenantId]
    );

    if (rows.length === 0) {
      throw new Error('Conversation not found or unauthorized.');
    }

    return { success: true };
  }

  static async saveMessage(
    conversationId: string,
    role: 'user' | 'assistant' | 'system',
    content: string,
    metadata?: any
  ): Promise<SerializedAIMessage> {
    await ensureAiConversationTables();
    const rows = await query<{
      id: string;
      role: string;
      content: string;
      metadata: any;
      created_at: Date;
    }>(
      `INSERT INTO institutional_ai_messages (conversation_id, role, content, metadata)
       VALUES ($1::uuid, $2, $3, $4::jsonb)
       RETURNING id, role, content, metadata, created_at;`,
      [conversationId, role, content, metadata ? JSON.stringify(metadata) : null]
    );

    await query(
      `UPDATE institutional_ai_conversations SET updated_at = NOW() WHERE id::text = $1;`,
      [conversationId]
    );

    const message = rows[0];
    return {
      id: message.id,
      role: message.role as 'user' | 'assistant' | 'system',
      content: message.content,
      metadata: message.metadata,
      createdAt: new Date(message.created_at).toISOString(),
    };
  }

  static generateTitleFromPrompt(prompt: string): string {
    const clean = prompt.replace(/\s+/g, ' ').trim();
    if (!clean) return 'New Chat';
    if (clean.length <= 40) return clean;
    return clean.slice(0, 37) + '...';
  }
}
