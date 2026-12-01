import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { FIREBASE_META, type FirestoreErrorInfo } from '../firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let parsedFirestore: FirestoreErrorInfo | null = null;
    try {
      if (this.state.error?.message.startsWith('{')) {
        parsedFirestore = JSON.parse(this.state.error.message) as FirestoreErrorInfo;
      }
    } catch {
      parsedFirestore = null;
    }

    const rawMsg = parsedFirestore?.error || this.state.error?.message || 'Unexpected error';
    const isQuotaError = rawMsg.toLowerCase().includes('quota exceeded');
    const isFreeReadQuota = rawMsg.includes(
      "Quota exceeded for quota metric 'Free daily read units per project (free tier database)'"
    );

    return (
      <div className="min-h-screen bg-[#F7F8F5] flex items-center justify-center p-6">
        <div className="max-w-xl w-full rounded-xl border border-[#FECACA] bg-white p-6 space-y-4">
          <div className="flex items-start gap-3 text-[#991B1B]">
            <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
            <div>
              <h1 className="text-lg font-bold">Something went wrong</h1>
              <p className="text-sm text-[#4E5D53] mt-1">{rawMsg}</p>
            </div>
          </div>

          {isQuotaError && (
            <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-3.5 text-xs text-[#78350F] space-y-1.5">
              <p className="font-semibold">Firestore Free-Tier Usage Quota Reached</p>
              <p>
                Daily Spark free-tier quota resets the next day. Details are listed under the Spark plan column in the Enterprise edition section of{' '}
                <a
                  href="https://firebase.google.com/pricing#cloud-firestore"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-semibold"
                >
                  Firebase Pricing
                </a>
                .
              </p>
              {isFreeReadQuota && (
                <p>
                  Manage or upgrade your database directly at:{' '}
                  <a
                    href={`https://console.firebase.google.com/project/${FIREBASE_META.projectId}/firestore/databases/${FIREBASE_META.firestoreDatabaseId}/data?openUpgradeDialog=true`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline font-semibold"
                  >
                    Open Firestore Console
                  </a>
                </p>
              )}
            </div>
          )}

          {parsedFirestore && (
            <pre className="rounded-lg border border-[#E4E7DF] bg-[#F7F8F5] p-3 text-[11px] font-mono-num text-[#4E5D53] overflow-x-auto">
              {JSON.stringify(
                {
                  operationType: parsedFirestore.operationType,
                  path: parsedFirestore.path,
                  userId: parsedFirestore.authInfo.userId || 'signed-out',
                },
                null,
                2
              )}
            </pre>
          )}

          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, error: null });
              window.location.reload();
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1B5E3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#154B2E] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Reload Application
          </button>
        </div>
      </div>
    );
  }
}
