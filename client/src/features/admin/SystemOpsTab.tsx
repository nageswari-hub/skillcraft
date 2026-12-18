import React from 'react';
import { BannersPanel } from './BannersPanel';
import { WebhooksPanel } from './WebhooksPanel';

export const SystemOpsTab: React.FC = () => {
  return (
    <div className="space-y-6">
      <BannersPanel />
      <WebhooksPanel />
    </div>
  );
};
