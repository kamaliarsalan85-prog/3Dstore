import React, { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'خطای غیرمنتظره رخ داد.' };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div dir="rtl" className="min-h-screen bg-[#FAF8F5] text-[#141416] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-black/10 p-8 rounded-xl">
            <h1 className="text-xl font-bold mb-3">بروز خطا در بارگذاری بخش</h1>
            <p className="text-sm text-zinc-600 mb-6 leading-relaxed">
              متأسفانه مشکلی در اجرای این صفحه پیش آمد. می‌توانید صفحه را مجدداً بارگذاری کنید یا به فروشگاه کلاسیک بروید.
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-5 py-2.5 bg-[#141416] text-white text-sm font-medium rounded-lg hover:bg-zinc-800 transition-colors"
              >
                بارگذاری مجدد
              </button>
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="px-5 py-2.5 border border-black/15 text-sm font-medium rounded-lg hover:bg-zinc-50 transition-colors"
              >
                تلاش مجدد
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
