import { screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import { CompanyOperationsScreen } from '@/features/company/company-operations-screen';
import { createDemoSeed } from '@/test-utils/demo-data';
import { renderWithProviders } from '@/test-utils/render';

describe('CompanyOperationsScreen', () => {
  it('keeps the export filter removed from operations', () => {
    renderWithProviders(<CompanyOperationsScreen />);

    expect(screen.getByLabelText('Operations search')).toBeOnTheScreen();
    expect(screen.getByLabelText('Operations filter all')).toBeOnTheScreen();
    expect(screen.getByLabelText('Operations filter digest')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Operations filter export')).toBeNull();
    expect(screen.queryByText('Exports')).toBeNull();
  });

  it('still renders legacy export runs in the combined view', async () => {
    const seed = createDemoSeed();
    seed.projectSnapshots.prj_000001?.activity_events.push({
      id: 'evt_legacy_export',
      project_id: 'prj_000001',
      actor_id: seed.currentUser.id,
      kind: 'export.generated',
      payload: {
        format: 'xlsx',
        file_name: 'legacy-export.xlsx',
        status: 'completed',
      },
      created_at: '2026-04-08T14:00:00.000Z',
    });

    renderWithProviders(<CompanyOperationsScreen />, { seed });

    await waitFor(() => {
      expect(screen.getByText('Mobile Launch workbook export')).toBeOnTheScreen();
    });

    expect(screen.queryByLabelText('Operations filter export')).toBeNull();
  });
});
