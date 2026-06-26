import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

import AddCompanyMemberSheet from '@/app/add-company-member';
import { renderWithProviders } from '@/test-utils/render';

const mockBack = jest.fn();

jest.mock('expo-router', () => {
  const React = jest.requireActual<typeof import('react')>('react');

  return {
    Stack: {
      Screen: ({
        options,
      }: {
        options?: {
          headerRight?: () => React.ReactNode;
        };
      }) => <>{options?.headerRight?.()}</>,
    },
    useRouter: () => ({
      back: mockBack,
    }),
  };
});

describe('AddCompanyMemberSheet', () => {
  beforeEach(() => {
    mockBack.mockReset();
  });

  it('closes the sheet from the close action', () => {
    renderWithProviders(<AddCompanyMemberSheet />);

    fireEvent.press(screen.getByLabelText('Close'));

    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it('closes the sheet after a teammate invitation is sent', async () => {
    renderWithProviders(<AddCompanyMemberSheet />);

    fireEvent.changeText(screen.getByLabelText('Email'), 'designer@example.com');
    fireEvent.press(screen.getByText('Send invitation'));

    await waitFor(() => {
      expect(mockBack).toHaveBeenCalledTimes(1);
    });
  });
});
