import { studentTools } from './student';
import { parentTools } from './parent';
import { teacherTools } from './teacher';
import { adminTools } from './admin';
import { superAdminTools } from './super-admin';
import { sharedTools } from './shared';
import { actionProposalTools } from './actions';
import type { AITool, GroqFunctionTool, ToolExecutionResult } from './types';
import type { AIUserContext } from '../core/types';

export * from './types';

// Master list of all registered tools
const ALL_TOOLS: AITool[] = [
  ...studentTools,
  ...parentTools,
  ...teacherTools,
  ...adminTools,
  ...superAdminTools,
  ...sharedTools,
  ...actionProposalTools,
];

// O(1) Tool lookup map
const toolsByName = new Map<string, AITool>();
for (const tool of ALL_TOOLS) {
  toolsByName.set(tool.name, tool);
}

import { hasPlatformPermissionValue } from '@/lib/auth/platform-users';

/**
 * Returns the list of executable tools authorized for the user's role and platform permissions.
 * Enforces role isolation and least-privilege permissions for non-root SUPER_ADMIN callers.
 */
export function getToolsForRole(role: string, context?: Partial<Pick<AIUserContext, 'permissions' | 'isRootOwner'>>): AITool[] {
  const normalizedRole = role.toUpperCase();
  return ALL_TOOLS.filter((t) => {
    if (!t.allowedRoles.includes(normalizedRole)) return false;
    if (normalizedRole === 'SUPER_ADMIN' && t.requiredPlatformPermission) {
      return hasPlatformPermissionValue(
        context?.permissions,
        t.requiredPlatformPermission,
        Boolean(context?.isRootOwner)
      );
    }
    return true;
  });
}

/**
 * Converts authorized role tools into Groq / OpenAI compatible function calling specifications.
 */
export function getGroqToolsForRole(role: string, context?: Partial<Pick<AIUserContext, 'permissions' | 'isRootOwner'>>): GroqFunctionTool[] {
  const tools = getToolsForRole(role, context);
  return tools.map((t) => ({
    type: 'function',
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    },
  }));
}

/**
 * Safely executes a registered tool on the server with full authorization and tenant verification.
 */
export async function executeTool(
  toolName: string,
  args: Record<string, unknown>,
  context: AIUserContext
): Promise<ToolExecutionResult> {
  const tool = toolsByName.get(toolName);

  if (!tool) {
    return {
      success: false,
      data: null,
      error: `Requested tool '${toolName}' is not registered in the system.`,
    };
  }

  // Enforce server-side role authorization before execution
  const normalizedRole = context.role.toUpperCase();
  if (!tool.allowedRoles.includes(normalizedRole)) {
    return {
      success: false,
      data: null,
      error: `Security Error: Role '${context.role}' is not authorized to execute '${toolName}'.`,
    };
  }

  // Enforce fine-grained platform permissions for non-root SUPER_ADMIN tools
  if (normalizedRole === 'SUPER_ADMIN' && tool.requiredPlatformPermission) {
    const allowed = hasPlatformPermissionValue(
      context.permissions,
      tool.requiredPlatformPermission,
      Boolean(context.isRootOwner)
    );
    if (!allowed) {
      return {
        success: false,
        data: null,
        error: `Security Error: Missing required platform permission for '${toolName}'.`,
      };
    }
  }

  try {
    return await tool.execute(args, context);
  } catch (err: any) {
    console.error(`[AI TOOL EXECUTION ERROR] (${toolName}):`, err);
    return {
      success: false,
      data: null,
      error: err.message || `An error occurred while executing ${toolName}.`,
    };
  }
}
