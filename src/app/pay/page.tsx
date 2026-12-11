'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  CreditCard,
  Loader2,
  CheckCircle2,
  Mail,
  Phone,
  ShieldCheck,
  Lock,
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';

declare global {
  interface Window {
    Razorpay: any;
  }
}

function PaymentContent() {
  const searchParams = useSearchParams();
  const { success, error: toastError } = useToast();

  const [institution, setInstitution] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentSuccessData, setPaymentSuccessData] = useState<{
    invoiceNumber: string;
    paymentId: string;
    amount: number;
    paidAt: string;
  } | null>(null);

  const isRazorpayEnabled = process.env.NEXT_PUBLIC_ENABLE_RAZORPAY_CHECKOUT === 'true';

  // Load Razorpay script only when sandbox/live checkout has been verified and enabled
  useEffect(() => {
    if (!isRazorpayEnabled) return;
    const scriptId = 'razorpay-checkout-script';
    if (!document.getElementById(scriptId)) {
      const script = document.createElement('script');
      script.id = scriptId;
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      document.body.appendChild(script);
    }
  }, [isRazorpayEnabled]);

  // Fetch institution data
  useEffect(() => {
    const fetchInstData = async () => {
      try {
        const queryId = searchParams.get('institutionId') || searchParams.get('id');
        let endpoint = '/api/institution/data';
        if (queryId) {
          endpoint += `?institutionId=${encodeURIComponent(queryId)}`;
        }
        const res = await fetch(endpoint);
        const data = await res.json();
        if (data.success && data.institution) {
          setInstitution(data.institution);
          setEmail(data.institution.contact_email || '');
          setPhone(data.institution.contact_phone || '');
        }
      } catch (err) {
        console.error('Failed to load institution billing data:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchInstData();
  }, [searchParams]);

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center p-6 text-slate-500">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600 mb-3" />
        <p className="text-xs font-semibold">Loading payment gateway...</p>
      </div>
    );
  }

  if (!institution) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center p-6 text-center">
        <div className="p-6 border border-slate-200 rounded-2xl max-w-sm w-full space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Institution Not Found</h2>
          <p className="text-xs text-slate-500">
            Please verify the payment link or log in to your institutional workspace.
          </p>
        </div>
      </div>
    );
  }

  // Numbers & charges calculations
  const studentCount = parseInt(institution.student_count?.toString() || '0', 10);
  const staffCount = parseInt(institution.staff_count?.toString() || '0', 10);
  const perStudentCharge = parseFloat(institution.per_student_fee?.toString() || '0');
  const baseFee = parseFloat(institution.base_fee?.toString() || '0');
  const monthlyFee = parseFloat(institution.monthly_fee?.toString() || '0');

  // Compute usage charge first, falling back to fixed flat monthly plan fee when usage rate is 0
  const usageAmount = studentCount * perStudentCharge + baseFee;
  const totalAmount = usageAmount > 0 ? usageAmount : Math.max(0, monthlyFee);

  const nextDueDate = institution.next_due_date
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
    if (!isRazorpayEnabled) {
      toastError('Online Razorpay checkout is temporarily disabled pending verification.');
      return;
    }
    if (totalAmount <= 0) {
      toastError('No payment amount is due for this institution (Amount is ₹0).');
      return;
    }

    if (!email || !email.includes('@')) {
      toastError('Please enter a valid receipt email address.');
      return;
    }

    setIsProcessing(true);

    try {
      const orderRes = await fetch('/api/institution/billing/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          institution_id: institution.id,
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
        throw new Error('Payment gateway is still initializing. Please retry in a moment.');
      }

      const options = {
        key: orderData.keyId,
        amount: Math.round(orderData.amount * 100),
        currency: orderData.currency || 'INR',
        name: institution.name || 'Alpha Edu Hub',
        description: `Campus Subscription • ${studentCount} Students`,
        order_id: orderData.orderId,
        prefill: {
          name: institution.name || '',
          email: email.trim(),
          ...(phone.trim() ? { contact: phone.trim() } : {}),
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
            const verifyRes = await fetch('/api/institution/billing/verify-payment', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                institution_id: institution.id,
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

              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('platform-data-changed'));
              }
              success('Payment completed successfully! Invoice generated.');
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
      console.error('Payment initiation error:', err);
      toastError(err.message || 'Payment initiation failed. Please check network.');
      setIsProcessing(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 font-sans p-6 sm:p-12 flex flex-col items-center justify-center">
      {/* 2-D Flat Minimal Clean Card */}
      <div className="w-full max-w-2xl border border-slate-200 rounded-3xl p-8 sm:p-10 bg-white space-y-8 shadow-xs">
        {paymentSuccessData ? (
          /* Payment Confirmation View */
          <div className="text-center space-y-6">
            <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto text-emerald-600">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div className="space-y-1">
              <h1 className="text-2xl font-black text-slate-900">Payment Successful</h1>
              <p className="text-xs text-slate-500">
                Receipt generated and account status updated to satisfied.
              </p>
            </div>

            <div className="border border-slate-200 rounded-2xl p-6 bg-slate-50 text-left text-xs space-y-3">
              <div className="flex justify-between border-b border-slate-200 pb-2.5">
                <span className="text-slate-500">Institution</span>
                <span className="font-bold text-slate-900">{institution.name}</span>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-2.5">
                <span className="text-slate-500">Invoice Number</span>
                <span className="font-mono font-bold text-slate-900">
                  {paymentSuccessData.invoiceNumber}
                </span>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-2.5">
                <span className="text-slate-500">Razorpay Payment ID</span>
                <span className="font-mono font-bold text-slate-900">
                  {paymentSuccessData.paymentId}
                </span>
              </div>
              <div className="flex justify-between border-b border-slate-200 pb-2.5">
                <span className="text-slate-500">Amount Paid</span>
                <span className="font-mono font-bold text-emerald-700 text-sm">
                  ₹{paymentSuccessData.amount.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Receipt Sent To</span>
                <span className="font-mono text-slate-900">{email}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => window.close()}
              className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition-colors cursor-pointer"
            >
              Close Window
            </button>
          </div>
        ) : (
          /* Payment Form View */
          <div className="space-y-7">
            {/* Institution Identity & Due Date */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-slate-200 gap-4">
              <div>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Institution Name
                </span>
                <h1 className="text-2xl font-black text-slate-900 mt-0.5">{institution.name}</h1>
                <span className="text-xs text-slate-500 mt-0.5 block font-mono">
                  {institution.domain || `${institution.slug}.alphaeduhub.in`}
                </span>
              </div>

              <div className="text-left sm:text-right">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Next Due Date
                </span>
                <span className="text-xs font-bold text-slate-900 mt-0.5 block">{nextDueDate}</span>
                <span className="text-[11px] text-slate-400 font-mono capitalize">
                  Cycle: {institution.billing_cycle || 'monthly'}
                </span>
              </div>
            </div>

            {/* Counts & Charges Overview */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="p-3.5 border border-slate-200 rounded-2xl bg-slate-50">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Students</span>
                <span className="text-lg font-black text-slate-900 block mt-1">
                  {studentCount.toLocaleString('en-IN')}
                </span>
              </div>

              <div className="p-3.5 border border-slate-200 rounded-2xl bg-slate-50">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Faculty</span>
                <span className="text-lg font-black text-slate-900 block mt-1">
                  {staffCount.toLocaleString('en-IN')}
                </span>
              </div>

              <div className="p-3.5 border border-slate-200 rounded-2xl bg-slate-50">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">
                  Charge / Student
                </span>
                <span className="text-lg font-black text-blue-600 block mt-1 font-mono">
                  ₹{perStudentCharge.toLocaleString('en-IN')}
                </span>
              </div>

              <div className="p-3.5 border border-slate-200 rounded-2xl bg-slate-50">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Status</span>
                <span className="text-xs font-bold text-slate-900 block mt-2 capitalize">
                  {institution.payment_status || 'Paid'}
                </span>
              </div>
            </div>

            {/* Contact Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1.5 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  <span>Receipt Email</span>
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="billing@institution.edu"
                  className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-900 font-medium focus:outline-hidden focus:border-blue-600"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1.5 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-slate-400" />
                  <span>Phone Number</span>
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98000 00000"
                  className="w-full text-xs bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-slate-900 font-medium focus:outline-hidden focus:border-blue-600"
                />
              </div>
            </div>

            {/* Charges Breakdown */}
            <div className="border border-slate-200 rounded-2xl p-5 bg-slate-50 space-y-2.5 text-xs">
              <div className="font-bold text-slate-700 flex justify-between">
                <span>Charges Breakdown</span>
                <span className="text-[11px] font-mono text-slate-500">Amounts in INR (₹)</span>
              </div>

              <div className="flex justify-between text-slate-600">
                <span>
                  Active Students ({studentCount}) × ₹{perStudentCharge} / student
                </span>
                <span className="font-bold text-slate-900 font-mono">
                  ₹{(studentCount * perStudentCharge).toLocaleString('en-IN')}
                </span>
              </div>

              {baseFee > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Base Campus Platform Fee</span>
                  <span className="font-bold text-slate-900 font-mono">
                    ₹{baseFee.toLocaleString('en-IN')}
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

            {/* Pay Button */}
            <div>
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
                      <span>Connecting to Razorpay...</span>
                    </>
                  ) : (
                    <>
                      <CreditCard className="w-4 h-4 text-white" />
                      <span>Pay ₹{totalAmount.toLocaleString('en-IN')} via Razorpay</span>
                    </>
                  )}
                </button>
              ) : (
                <div className="p-4 border border-emerald-200 rounded-2xl bg-emerald-50 text-center space-y-1">
                  <span className="text-xs font-bold text-emerald-800 block">
                    No Charges Due (Amount: ₹0)
                  </span>
                  <p className="text-[11.5px] text-emerald-700">
                    No charge has been set for this institution. Your account is in good standing.
                  </p>
                </div>
              )}

              <div className="flex items-center justify-center gap-3 mt-4 text-[11px] text-slate-400">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>UPI, Cards, NetBanking • Secured by Razorpay</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function StandalonePaymentGatewayPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white flex items-center justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
        </div>
      }
    >
      <PaymentContent />
    </Suspense>
  );
}
