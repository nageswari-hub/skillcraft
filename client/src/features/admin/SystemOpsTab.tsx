import React from 'react';
import { BannersPanel } from './BannersPanel';
import { WebhooksPanel } from './WebhooksPanel';
import { ApiKeysPanel } from './ApiKeysPanel';

export const SystemOpsTab: React.FC = () => {
  return (
    <div className="space-y-6">
      <BannersPanel />
      <WebhooksPanel />
      <ApiKeysPanel />
    </div>
  );
};
