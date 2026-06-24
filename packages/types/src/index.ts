/**
 * Shared TypeScript types for NeuronCRM.
 *
 * Hand-written to keep cross-app contracts explicit and reviewable.
 * When the API exposes a new endpoint, its request/response shapes
 * should be reflected here so the web client (api-client package)
 * can stay strongly typed.
 */

// ---------- IDs ----------
export type ID = string;
export type ISODateString = string;

// ---------- Workspace & user ----------
export type WorkspaceRole = 'owner' | 'admin' | 'member' | 'viewer';

export interface Workspace {
  id: ID;
  name: string;
  slug: string;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface User {
  id: ID;
  email: string;
  name: string;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface WorkspaceMember {
  id: ID;
  workspaceId: ID;
  userId: ID;
  role: WorkspaceRole;
  createdAt: ISODateString;
}

export interface AuthSession {
  user: User;
  workspace: Workspace;
  role: WorkspaceRole;
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: ISODateString;
  refreshTokenExpiresAt: ISODateString;
}

// ---------- Auth payloads ----------
export interface SignupRequest {
  email: string;
  password: string;
  name: string;
  workspaceName: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RefreshRequest {
  refreshToken: string;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  token: string;
  password: string;
}

export interface MeResponse {
  user: User;
  workspace: Workspace;
  role: WorkspaceRole;
}

// ---------- Core CRM domain ----------
export type ActivityType = 'call' | 'email' | 'meeting' | 'note' | 'task';

export interface Contact {
  id: ID;
  workspaceId: ID;
  companyId: ID | null;
  firstName: string;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  title: string | null;
  ownerId: ID | null;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface Company {
  id: ID;
  workspaceId: ID;
  name: string;
  domain: string | null;
  industry: string | null;
  size: string | null;
  ownerId: ID | null;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface Pipeline {
  id: ID;
  workspaceId: ID;
  name: string;
  isDefault: boolean;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface PipelineStage {
  id: ID;
  workspaceId: ID;
  pipelineId: ID;
  name: string;
  position: number;
  probability: number; // 0..100
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export type DealStatus = 'open' | 'won' | 'lost';

export interface Deal {
  id: ID;
  workspaceId: ID;
  pipelineId: ID;
  stageId: ID;
  name: string;
  companyId: ID | null;
  primaryContactId: ID | null;
  ownerId: ID | null;
  amount: number; // minor units (cents) — keeps math exact
  currency: string; // ISO-4217
  status: DealStatus;
  expectedCloseAt: ISODateString | null;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface Activity {
  id: ID;
  workspaceId: ID;
  type: ActivityType;
  subject: string;
  body: string | null;
  occurredAt: ISODateString;
  contactId: ID | null;
  companyId: ID | null;
  dealId: ID | null;
  ownerId: ID | null;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface Tag {
  id: ID;
  workspaceId: ID;
  name: string;
  color: string | null;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

// ---------- API envelope ----------
export interface ApiError {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
