import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Linking, StyleSheet } from 'react-native';

import { SUPPORT_MAILTO_URL } from '@/config/support';
import { LoginScreen } from '@/features/auth/login-screen';
import { renderWithProviders } from '@/test-utils/render';

describe('LoginScreen', () => {
  const openURLSpy = jest
    .spyOn(Linking, 'openURL')
    .mockResolvedValue(undefined);

  beforeEach(() => {
    openURLSpy.mockClear();
  });

  it('shows the password login actions while idle', () => {
    renderWithProviders(<LoginScreen />);

    expect(screen.getByLabelText('KompleteFlow logo')).toBeOnTheScreen();
    expect(screen.queryByText('Continue with SSO')).toBeNull();
    expect(screen.getByText('Continue with Google')).toBeOnTheScreen();
    expect(screen.queryByText('See demo')).toBeNull();
    expect(screen.getByText('Contact us')).toBeOnTheScreen();
    expect(
      StyleSheet.flatten(screen.getByTestId('login-contact-action').props.style),
    ).toEqual(expect.objectContaining({ alignSelf: 'center' }));
    expect(
      screen.queryByText(
        'Use the email or username your workspace administrator provisioned for you.',
      ),
    ).toBeNull();
    expect(screen.getByText(
        'Need access? Ask your workspace admin to send you an invitation.',
      ),).toBeOnTheScreen();
    expect(screen.queryByLabelText('Need an account? Create one')).toBeNull();
  });

  it('opens the default mail app for contact', async () => {
    renderWithProviders(<LoginScreen />);

    fireEvent.press(screen.getByText('Contact us'));

    await waitFor(() => {
      expect(openURLSpy).toHaveBeenCalledWith(SUPPORT_MAILTO_URL);
    });
  });

  it('hides the SSO button while transitioning after sign-in', () => {
    renderWithProviders(<LoginScreen isTransitioning />);

    expect(screen.getByText('Signing in')).toBeOnTheScreen();
    expect(screen.getByText('Preparing your workspace.')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Email or username')).toBeNull();
    expect(screen.queryByText('Enter the workspace')).toBeNull();
    expect(screen.queryByText('Continue with SSO')).toBeNull();
    expect(screen.queryByText('Continue with Google')).toBeNull();
  });

  it('shows recovery errors without leaving the sign-in form', () => {
    renderWithProviders(<LoginScreen recoveryError="Workspace unavailable." />);

    expect(screen.getByText('Sign in')).toBeOnTheScreen();
    expect(screen.getByText('Workspace unavailable.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Email or username')).toBeOnTheScreen();
    expect(screen.queryByText('Continue with SSO')).toBeNull();
  });

  it('logs in and triggers the success callback', async () => {
    const onSuccess = jest.fn();

    renderWithProviders(<LoginScreen onSuccess={onSuccess} />);

    fireEvent.changeText(screen.getByLabelText('Email or username'), 'owner@example.com');
    fireEvent.changeText(screen.getByLabelText('Password'), 'secret123');
    fireEvent.press(screen.getByText('Enter the workspace'));

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
  });

  it('signs in with Google OAuth and triggers the success callback', async () => {
    const onSuccess = jest.fn();

    renderWithProviders(<LoginScreen onSuccess={onSuccess} />);

    fireEvent.press(screen.getByText('Continue with Google'));

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
  });

  it('verifies a sign-in code when Clerk requires a second factor', async () => {
    const onSuccess = jest.fn();

    renderWithProviders(<LoginScreen onSuccess={onSuccess} />);

    fireEvent.changeText(screen.getByLabelText('Email or username'), 'mfa@example.com');
    fireEvent.changeText(screen.getByLabelText('Password'), 'needscode');
    fireEvent.press(screen.getByText('Enter the workspace'));

    await screen.findByText(
      'Enter the verification code sent to mfa@example.com.',
    );

    fireEvent.changeText(screen.getByLabelText('Verification code'), '123456');
    fireEvent.press(screen.getByText('Verify code'));

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
  });

  it('starts email-code sign-in when no password is entered', async () => {
    const onSuccess = jest.fn();

    renderWithProviders(<LoginScreen onSuccess={onSuccess} />);

    fireEvent.changeText(screen.getByLabelText('Email or username'), 'nora');
    fireEvent.press(screen.getByText('Enter the workspace'));

    await screen.findByText(
      'Enter the verification code sent to nora@example.com.',
    );

    expect(screen.queryByLabelText('Password')).toBeNull();

    fireEvent.changeText(screen.getByLabelText('Verification code'), '123456');
    fireEvent.press(screen.getByText('Verify code'));

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
  });

  it('verifies a sign-in code when Clerk requires client trust', async () => {
    const onSuccess = jest.fn();

    renderWithProviders(<LoginScreen onSuccess={onSuccess} />);

    fireEvent.changeText(screen.getByLabelText('Email or username'), 'manager@example.com');
    fireEvent.changeText(screen.getByLabelText('Password'), 'clienttrust');
    fireEvent.press(screen.getByText('Enter the workspace'));

    await screen.findByText(
      'Enter the verification code sent to manager@example.com.',
    );

    fireEvent.changeText(screen.getByLabelText('Verification code'), '123456');
    fireEvent.press(screen.getByText('Verify code'));

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
  });

  it('shows a precise error when Clerk requires an unsupported email link step', async () => {
    renderWithProviders(<LoginScreen />);

    fireEvent.changeText(screen.getByLabelText('Email or username'), 'manager@example.com');
    fireEvent.changeText(screen.getByLabelText('Password'), 'emaillink');
    fireEvent.press(screen.getByText('Enter the workspace'));

    await screen.findByText(
      'This account requires an email link to continue. Email-link verification is not available in the mobile app.',
    );
  });

  it('logs in with a username and password', async () => {
    const onSuccess = jest.fn();

    renderWithProviders(<LoginScreen onSuccess={onSuccess} />);

    fireEvent.changeText(screen.getByLabelText('Email or username'), 'owner');
    fireEvent.changeText(screen.getByLabelText('Password'), 'secret123');
    fireEvent.press(screen.getByText('Enter the workspace'));

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
  });

  it('continues password sign-in when Clerk requires password as the first factor', async () => {
    const onSuccess = jest.fn();

    renderWithProviders(<LoginScreen onSuccess={onSuccess} />);

    fireEvent.changeText(screen.getByLabelText('Email or username'), 'owner@example.com');
    fireEvent.changeText(screen.getByLabelText('Password'), 'passwordfactor');
    fireEvent.press(screen.getByText('Enter the workspace'));

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
  });

  it('masks credential errors during password sign-in', async () => {
    renderWithProviders(<LoginScreen />);

    fireEvent.changeText(screen.getByLabelText('Email or username'), 'owner');
    fireEvent.changeText(screen.getByLabelText('Password'), 'wrongpass');
    fireEvent.press(screen.getByText('Enter the workspace'));

    expect(await screen.findByText('Unable to sign in with those credentials.'),).toBeOnTheScreen();
    expect(
      screen.queryByText('Password is incorrect. Try again, or use another method.'),
    ).toBeNull();
  });

  it('tells the user to use an email address when the Clerk instance does not allow username sign-in', async () => {
    renderWithProviders(<LoginScreen />);

    fireEvent.changeText(screen.getByLabelText('Email or username'), 'shibang');
    fireEvent.changeText(screen.getByLabelText('Password'), 'secret123');
    fireEvent.press(screen.getByText('Enter the workspace'));

    expect(
      await screen.findByText(
        'This workspace uses email sign-in. Enter your email address.',
      ),
    ).toBeOnTheScreen();
  });

  it('points Google-only accounts to Google sign-in', async () => {
    renderWithProviders(<LoginScreen />);

    fireEvent.changeText(screen.getByLabelText('Email or username'), 'rockxnz@gmail.com');
    fireEvent.changeText(screen.getByLabelText('Password'), 'oauthgoogle');
    fireEvent.press(screen.getByText('Enter the workspace'));

    expect(
      await screen.findByText(
        'Use Continue with Google to sign in.',
      ),
    ).toBeOnTheScreen();
  });

  it('restores Google sign-in when returning from verification to password sign-in', async () => {
    renderWithProviders(<LoginScreen />);

    fireEvent.changeText(screen.getByLabelText('Email or username'), 'rockxnz@gmail.com');
    fireEvent.changeText(screen.getByLabelText('Password'), 'emailcodewithgoogle');
    fireEvent.press(screen.getByText('Enter the workspace'));

    expect(
      await screen.findByText(
        'Enter the verification code sent to rockxnz@gmail.com.',
      ),
    ).toBeOnTheScreen();

    fireEvent.press(screen.getByText('Back to password sign in'));

    await waitFor(() => {
      expect(screen.getByText('Enter the workspace')).toBeOnTheScreen();
    });
    expect(screen.queryByText('Continue with SSO')).toBeNull();
    expect(screen.getByText('Continue with Google')).toBeOnTheScreen();
  });
});
