import React from 'react';
import { FeatureFlagsPanel } from './FeatureFlagsPanel';
import { BackupPanel } from './BackupPanel';
import { BannersPanel } from './BannersPanel';
import { WebhooksPanel } from './WebhooksPanel';
import { ApiKeysPanel } from './ApiKeysPanel';

export const SystemOpsTab: React.FC = () => {
  return (
    <div className="space-y-6">
      <BackupPanel />
      <FeatureFlagsPanel />
      <BannersPanel />
      <WebhooksPanel />
      <ApiKeysPanel />
    </div>
  );
};
