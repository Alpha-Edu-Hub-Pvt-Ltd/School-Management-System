'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  CreditCard,
  Loader2,
  Mail,
  Phone,
  Building2,
  Users,
  GraduationCap,
  Calendar,
  Receipt,
  Download,
  Lock,
} from 'lucide-react';
import { useInstitution } from '@/context/InstitutionContext';
import { useToast } from '@/context/ToastContext';

declare global {
  interface Window {
    Razorpay: any;
  }
}

export default function InstitutionPaymentPage() {
  const router = useRouter();
  const { institution, stats, refresh } = useInstitution();
  const { success, error: toastError } = useToast();

  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentSuccessData, setPaymentSuccessData] = useState<{
    invoiceNumber: string;
    paymentId: string;
    amount: number;
    paidAt: string;
  } | null>(null);

  // Sync contact info once institution is loaded
  useEffect(() => {
    if (institution) {
      if (institution.contact_email && !email) {
        setEmail(institution.contact_email);
      }
      if (institution.contact_phone && !phone) {
        setPhone(institution.contact_phone);
      }
    }
  }, [institution]);

  // Load Razorpay checkout script
  useEffect(() => {
    const scriptId = 'razorpay-checkout-script';
    if (!document.getElementById(scriptId)) {
      const script = document.createElement('script');
      script.id = scriptId;
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      document.body.appendChild(script);
    }
  }, []);

  // Numbers & charges calculations
  const studentCount = institution?.student_count ?? stats.studentCount ?? 0;
  const staffCount = institution?.staff_count ?? stats.staffCount ?? 0;
  const perStudentCharge = parseFloat(institution?.per_student_fee?.toString() || '0');
  const baseFee = parseFloat(institution?.base_fee?.toString() || '0');
  const monthlyFallback = parseFloat(institution?.monthly_fee?.toString() || '0');

  // "if no amount is set by the institions then consider the set amount 0"
  let totalAmount = studentCount * perStudentCharge + baseFee;
  if (totalAmount <= 0 && perStudentCharge === 0 && baseFee === 0 && monthlyFallback > 0) {
    totalAmount = monthlyFallback;
  }
  if (totalAmount < 0) totalAmount = 0;

  const nextDueDateFormatted = institution?.next_due_date
    ? new Date(institution.next_due_date).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });

  const handlePay = async () => {
    if (totalAmount <= 0) {
      toastError('No payment amount has been configured for this institution (Amount is ₹0).');
      return;
    }

    if (!email || !email.includes('@')) {
      toastError('Please enter a valid receipt email address.');
      return;
    }

    setIsProcessing(true);

    try {
      // 1. Create order on server
      const orderRes = await fetch('/api/institution/billing/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          institution_id: institution?.id,
          receipt_email: email,
          receipt_phone: phone,
        }),
      });

      const orderData = await orderRes.json();

      if (!orderData.success) {
        throw new Error(orderData.error || 'Failed to initialize payment gateway order');
      }

      if (orderData.zeroAmount) {
        toastError('No billing amount currently set for this campus.');
        setIsProcessing(false);
        return;
      }

      if (typeof window.Razorpay === 'undefined') {
        throw new Error('Payment gateway SDK is still loading. Please retry in a moment.');
      }

      // 2. Open Razorpay Checkout modal
      const options = {
        key: orderData.keyId,
        amount: Math.round(orderData.amount * 100),
        currency: orderData.currency || 'INR',
        name: institution?.name || 'Alpha Edu Hub',
        description: `Campus Subscription • ${studentCount} Students`,
        order_id: orderData.orderId,
        prefill: {
          name: institution?.name || '',
          email: email.trim(),
          contact: phone.trim() || '9999999999',
        },
        theme: {
          color: '#2563eb',
        },
        modal: {
          ondismiss: () => {
            setIsProcessing(false);
          },
        },
        handler: async (response: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => {
          try {
            // 3. Verify payment on server
            const verifyRes = await fetch('/api/institution/billing/verify-payment', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                institution_id: institution?.id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_signature: response.razorpay_signature,
                amount: totalAmount,
              }),
            });

            const verifyData = await verifyRes.json();

            if (verifyData.success) {
              setPaymentSuccessData({
                invoiceNumber: verifyData.invoiceNumber || 'INV-2026-LIVE',
                paymentId: response.razorpay_payment_id,
                amount: totalAmount,
                paidAt: new Date().toLocaleString('en-IN'),
              });

              // Dispatch event to update sidebar button satisfaction across tabs
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('platform-data-changed'));
              }
              await refresh();
              success('Payment completed successfully! Official invoice generated.');
            } else {
              toastError(verifyData.error || 'Payment confirmation failed.');
            }
          } catch (err: any) {
            toastError(err.message || 'Error recording verified payment.');
          } finally {
            setIsProcessing(false);
          }
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', (failRes: any) => {
        console.error('Payment failed:', failRes.error);
        toastError(failRes.error?.description || 'Payment was unsuccessful.');
        setIsProcessing(false);
      });
      rzp.open();
    } catch (err: any) {
      console.error('Checkout error:', err);
      toastError(err.message || 'Payment initiation failed. Please check connection.');
      setIsProcessing(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 font-sans antialiased selection:bg-blue-100 selection:text-blue-900">
      {/* 2-D Flat Minimal Clean Header */}
      <header className="border-b border-slate-200 bg-white sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link
            href="/institution"
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Dashboard</span>
          </Link>

          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span className="text-xs font-bold text-slate-800">
              Alpha Edu Hub • Secure Payment Gateway
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-500">
            <Lock className="w-3.5 h-3.5 text-emerald-600" />
            <span>256-bit Encrypted</span>
          </div>
        </div>
      </header>

      {/* Main Flat 2-D Canvas */}
      <main className="max-w-3xl mx-auto px-6 py-10">
        {/* PAYMENT SUCCESS RECEIPT VIEW */}
        {paymentSuccessData ? (
          <div className="border border-slate-200 rounded-2xl p-8 bg-white space-y-6">
            <div className="text-center space-y-3">
              <div className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto text-emerald-600">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h1 className="text-2xl font-black text-slate-900">Payment Completed Successfully</h1>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Thank you! Your institutional subscription has been settled. Your campus workspace is in active good standing and the button above logout now reflects your satisfied status.
              </p>
            </div>

            {/* Official Flat Receipt */}
            <div className="border border-slate-200 rounded-xl p-6 bg-slate-50/50 space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px]">
                  Receipt Reference
                </span>
                <span className="font-mono font-bold text-slate-900">
                  {paymentSuccessData.invoiceNumber}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-slate-500 block text-[11px]">Institution</span>
                  <span className="font-bold text-slate-900 text-sm mt-0.5 block">
                    {institution?.name}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Razorpay Payment ID</span>
                  <span className="font-mono font-bold text-slate-900 mt-0.5 block truncate">
                    {paymentSuccessData.paymentId}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Amount Paid</span>
                  <span className="font-bold text-emerald-700 text-base mt-0.5 block font-mono">
                    ₹{paymentSuccessData.amount.toLocaleString('en-IN')}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">Timestamp</span>
                  <span className="font-medium text-slate-800 mt-0.5 block">
                    {paymentSuccessData.paidAt}
                  </span>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-3 flex items-center justify-between text-slate-600">
                <span>Receipt sent to:</span>
                <span className="font-bold text-slate-900 font-mono">{email}</span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <Link
                href="/institution"
                className="flex-1 py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs text-center transition-colors shadow-xs"
              >
                Return to Campus Dashboard
              </Link>
              <button
                type="button"
                onClick={() => window.print()}
                className="py-3 px-5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Print / Save Receipt</span>
              </button>
            </div>
          </div>
        ) : (
          /* STANDARD PAYMENT FORM VIEW */
          <div className="space-y-8">
            {/* Page Header */}
            <div>
              <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-blue-600">
                Subscription &amp; Invoicing
              </span>
              <h1 className="text-2xl font-black text-slate-900 mt-1 tracking-tight">
                Institutional Fee Payment
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Flat 2-D clean billing terminal for {institution?.name || 'Academic Institution'}.
              </p>
            </div>

            {/* Flat 2-D Details Cards */}
            <div className="border border-slate-200 rounded-2xl p-6 bg-white space-y-6">
              {/* Institution Identity Banner */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-slate-200 gap-4">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Institution Name
                  </span>
                  <h2 className="text-lg font-black text-slate-900 mt-0.5">
                    {institution?.name || 'Campus Workspace'}
                  </h2>
                  <span className="text-xs text-slate-500 mt-0.5 block">
                    Domain: {institution?.domain || `${institution?.slug || 'tenant'}.alphaeduhub.com`}
                  </span>
                </div>

                <div className="text-left sm:text-right">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Billing Cycle &amp; Due Date
                  </span>
                  <span className="text-xs font-bold text-slate-800 mt-0.5 block">
                    Due: {nextDueDateFormatted}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">
                    Cycle: {institution?.billing_cycle || 'Monthly'}
                  </span>
                </div>
              </div>

              {/* Roster Numbers & Capacities */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="p-3 border border-slate-200 rounded-xl bg-slate-50/60">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">
                    Students
                  </span>
                  <span className="text-base font-black text-slate-900 block mt-1">
                    {studentCount.toLocaleString('en-IN')}
                  </span>
                  <span className="text-[10px] text-slate-500">Enrolled Roster</span>
                </div>

                <div className="p-3 border border-slate-200 rounded-xl bg-slate-50/60">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">
                    Faculty
                  </span>
                  <span className="text-base font-black text-slate-900 block mt-1">
                    {staffCount.toLocaleString('en-IN')}
                  </span>
                  <span className="text-[10px] text-slate-500">Active Staff</span>
                </div>

                <div className="p-3 border border-slate-200 rounded-xl bg-slate-50/60">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">
                    Charge / Student
                  </span>
                  <span className="text-base font-black text-blue-600 block mt-1 font-mono">
                    ₹{perStudentCharge.toLocaleString('en-IN')}
                  </span>
                  <span className="text-[10px] text-slate-500">Admin Configured</span>
                </div>

                <div className="p-3 border border-slate-200 rounded-xl bg-slate-50/60">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">
                    Account Status
                  </span>
                  <span className="text-xs font-bold text-slate-900 block mt-2 capitalize">
                    {institution?.payment_status || 'Current'}
                  </span>
                  <span className="text-[10px] text-emerald-600 font-semibold">Active Tenant</span>
                </div>
              </div>

              {/* Receipt Contact Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1.5 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    <span>Receipt Email (Where invoice will be sent)</span>
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="billing@institution.edu"
                    className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-900 font-medium focus:outline-hidden focus:border-blue-600 transition-colors"
                    required
                  />
                  <span className="text-[10.5px] text-slate-400 mt-1 block">
                    Official tax invoice &amp; payment confirmation will be dispatched here.
                  </span>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1.5 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>Authorized Contact Phone</span>
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98000 00000"
                    className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-900 font-medium focus:outline-hidden focus:border-blue-600 transition-colors"
                  />
                  <span className="text-[10.5px] text-slate-400 mt-1 block">
                    For SMS transaction receipt and urgent payment confirmations.
                  </span>
                </div>
              </div>

              {/* Charges Breakdown Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden text-xs">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 font-bold text-slate-700 flex items-center justify-between">
                  <span>Charges Breakdown</span>
                  <span className="font-mono text-[11px] text-slate-500">Amounts in INR (₹)</span>
                </div>

                <div className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>
                      Active Student Quota: {studentCount} Students × ₹{perStudentCharge} / student
                    </span>
                    <span className="font-bold text-slate-900 font-mono">
                      ₹{(studentCount * perStudentCharge).toLocaleString('en-IN')}
                    </span>
                  </div>

                  {baseFee > 0 && (
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Base Campus Management Infrastructure Suite</span>
                      <span className="font-bold text-slate-900 font-mono">
                        ₹{baseFee.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}

                  {perStudentCharge === 0 && baseFee === 0 && monthlyFallback > 0 && (
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Standard Monthly Institutional Package</span>
                      <span className="font-bold text-slate-900 font-mono">
                        ₹{monthlyFallback.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}

                  <div className="border-t border-slate-200 pt-3 flex items-center justify-between text-sm font-black text-slate-900">
                    <span>Total Amount Payable</span>
                    <span className="text-xl text-blue-600 font-mono">
                      ₹{totalAmount.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Payment Action Bar */}
              <div className="pt-2">
                {totalAmount > 0 ? (
                  <button
                    type="button"
                    onClick={handlePay}
                    disabled={isProcessing}
                    className="w-full py-3.5 px-6 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold text-sm transition-all flex items-center justify-center gap-2.5 shadow-xs cursor-pointer disabled:opacity-60"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-white" />
                        <span>Opening Razorpay Secure Gateway...</span>
                      </>
                    ) : (
                      <>
                        <CreditCard className="w-4 h-4 text-white" />
                        <span>Pay ₹{totalAmount.toLocaleString('en-IN')} via Razorpay Live</span>
                      </>
                    )}
                  </button>
                ) : (
                  <div className="p-4 border border-emerald-200 rounded-xl bg-emerald-50/70 text-center space-y-1">
                    <span className="text-xs font-bold text-emerald-800 block">
                      No Outstanding Charges (Amount: ₹0)
                    </span>
                    <p className="text-[11px] text-emerald-700">
                      No charge has been set for this institution by Super Admin. You are in good standing.
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-center gap-4 mt-3 text-[11px] text-slate-400">
                  <span className="flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>UPI, RuPay, Visa, Mastercard, NetBanking</span>
                  </span>
                  <span>•</span>
                  <span>Instant Settlement</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
