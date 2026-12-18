import React from 'react';
import { BannersPanel } from './BannersPanel';
import { WebhooksPanel } from './WebhooksPanel';
import { ApiKeysPanel } from './ApiKeysPanel';
import { FeatureFlagsPanel } from './FeatureFlagsPanel';

export const SystemOpsTab: React.FC = () => {
  return (
    <div className="space-y-6">
      <FeatureFlagsPanel />
      <BannersPanel />
      <WebhooksPanel />
      <ApiKeysPanel />
    </div>
  );
};
