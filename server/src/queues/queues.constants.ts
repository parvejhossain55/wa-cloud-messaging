export const CAMPAIGN_QUEUE = 'campaigns';
export const WEBHOOK_QUEUE = 'webhooks';

export interface CampaignStepJobData {
  campaignId: number;
  userId: string;
}

export interface WebhookDeliveryJobData {
  userId: string;
  deviceId: string;
  url: string;
  secret?: string | null;
  payload: Record<string, unknown>;
}
