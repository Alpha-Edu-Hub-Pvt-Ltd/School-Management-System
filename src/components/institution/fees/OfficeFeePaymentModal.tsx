'use client';

import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  X,
  IndianRupee,
  Loader2,
  ShieldCheck,
  UserCheck,
  Phone,
  Mail,
  CheckCircle2,
  ArrowLeft,
  Calendar,
  Hash,
  Radio,
  ScanLine,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import ModalPortal from '@/components/ui/ModalPortal';

declare global {
  interface Window {
    Razorpay: any;
  }
}

export interface VerifiedStudentDetails {
  id: string;
  student_code: string;
  full_name: string;
  class_grade: string;
  section: string;
  dob: string;
  guardian_name: string;
  mobile_number: string;
  receipt_email: string;
  fee_status: string;
  fee_amount_paid: number;
  fee_amount_due: number;
}

interface VerifiedPaymentResult {
  receiptNumber: string;
  transactionId: string;
  paidAmount: number;
  newPaidTotal: number;
  newDueTotal: number;
  feeStatus: string;
}

interface OfficeFeePaymentModalProps {
  open: boolean;
  initialIdentifier?: string;
  onClose: () => void;
  onPaymentRecorded: () => void;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
}

export default function OfficeFeePaymentModal({
  open,
  initialIdentifier = '',
  onClose,
  onPaymentRecorded,
  onError,
  onSuccess,
}: OfficeFeePaymentModalProps) {
  // Step 1: Identify student via Manual (Reg # + DOB) OR NFC/RFID Card
  const [lookupMode, setLookupMode] = useState<'manual' | 'nfc'>('manual');
  const [identifier, setIdentifier] = useState('');
  const [dob, setDob] = useState('');
  const [cardUid, setCardUid] = useState('');
  const [nfcListening, setNfcListening] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');

  // Step 2: Verified student & payment module
  const [verifiedStudent, setVerifiedStudent] = useState<VerifiedStudentDetails | null>(null);
  const [institutionName, setInstitutionName] = useState('');
  const [razorpayEnabled, setRazorpayEnabled] = useState(false);

  const [mobileNumber, setMobileNumber] = useState('');
  const [receiptEmail, setReceiptEmail] = useState('');
  const [customAmount, setCustomAmount] = useState('');
  const [title, setTitle] = useState('');
  const [term, setTerm] = useState('');
  const [paymentChannel, setPaymentChannel] = useState<'razorpay' | 'offline'>('razorpay');
  const [offlineMode, setOfflineMode] = useState('UPI');
  const [transactionRef, setTransactionRef] = useState('');
  const [processing, setProcessing] = useState(false);
  const [receiptResult, setReceiptResult] = useState<VerifiedPaymentResult | null>(null);

  useEffect(() => {
    if (!open) return;
    setLookupMode('manual');
    setIdentifier(initialIdentifier);
    setDob('');
    setCardUid('');
    setNfcListening(false);
    setLookupError('');
    setVerifiedStudent(null);
    setInstitutionName('');
    setRazorpayEnabled(false);
    setMobileNumber('');
    setReceiptEmail('');
    setCustomAmount('');
    setTitle('');
    setTerm('');
    setPaymentChannel('razorpay');
    setOfflineMode('UPI');
    setTransactionRef('');
    setReceiptResult(null);
  }, [open, initialIdentifier]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !processing) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, processing, onClose]);

  const ensureRazorpayScript = () =>
    new Promise<boolean>((resolve) => {
      if (typeof window !== 'undefined' && typeof window.Razorpay !== 'undefined') {
        resolve(true);
        return;
      }
      const existing = document.getElementById('razorpay-checkout-script') as HTMLScriptElement | null;
      if (existing) {
        existing.addEventListener('load', () => resolve(true));
        existing.addEventListener('error', () => resolve(false));
        return;
      }
      const script = document.createElement('script');
      script.id = 'razorpay-checkout-script';
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });

  if (!open) return null;

  const runLookupRequest = async (payload: Record<string, string>) => {
    try {
      setLookupLoading(true);
      const res = await fetch('/api/institution/fees/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.student) {
        setLookupError(data.error || 'Unable to verify student.');
        return;
      }

      const stu: VerifiedStudentDetails = data.student;
      const canUseRazorpay = Boolean(data.razorpay?.enabled);
      setVerifiedStudent(stu);
      setInstitutionName(data.institutionName || '');
      setRazorpayEnabled(canUseRazorpay);
      setPaymentChannel(canUseRazorpay ? 'razorpay' : 'offline');
      setMobileNumber(stu.mobile_number || '');
      setReceiptEmail(stu.receipt_email || '');
      setCustomAmount('');
      setTitle('');
      setTerm('');
      setTransactionRef('');
      setReceiptResult(null);
    } catch (err: any) {
      setLookupError(err?.message || 'Student verification failed.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError('');
    if (lookupMode === 'nfc') {
      if (!cardUid.trim()) {
        setLookupError('Tap an NFC/RFID card or enter its Card UID.');
        return;
      }
      await runLookupRequest({ card_uid: cardUid.trim() });
      return;
    }

    if (!identifier.trim() || !dob) {
      setLookupError('Enter Registration Number or Email along with Date of Birth.');
      return;
    }
    await runLookupRequest({ identifier: identifier.trim(), dob });
  };

  const handleWebNfcScan = async () => {
    setLookupError('');
    const NDEFReaderCtor = typeof window !== 'undefined' ? (window as any).NDEFReader : undefined;
    if (!NDEFReaderCtor) {
      setLookupError('Web NFC is not supported on this browser. Use a USB/Bluetooth NFC reader in the Card UID box.');
      return;
    }
    try {
      setNfcListening(true);
      const reader = new NDEFReaderCtor();
      await reader.scan();
      reader.onreading = (event: any) => {
        const serial = String(event?.serialNumber || '').trim().toUpperCase();
        setNfcListening(false);
        if (serial) {
          setCardUid(serial);
          runLookupRequest({ card_uid: serial });
        } else {
          setLookupError('Card tapped, but no UID serial number was readable.');
        }
      };
    } catch (err: any) {
      setNfcListening(false);
      setLookupError(err?.message || 'Unable to start Web NFC reader.');
    }
  };

  const handleRazorpayCheckout = async (amountNum: number) => {
    if (!verifiedStudent) return;
    setProcessing(true);

    try {
      const orderRes = await fetch('/api/institution/fees/razorpay/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: verifiedStudent.id,
          amountInRupees: amountNum,
          receipt_email: receiptEmail.trim(),
          mobile_number: mobileNumber.trim(),
          title: title.trim(),
          term: term.trim(),
        }),
      });
      const orderData = await orderRes.json();
      if (!orderRes.ok || !orderData.success) {
        throw new Error(orderData.error || 'Could not initiate Razorpay order.');
      }

      const loaded = await ensureRazorpayScript();
      if (!loaded || typeof window.Razorpay === 'undefined') {
        throw new Error('Unable to load Razorpay Checkout script. Please check network connection.');
      }

      const prefill: Record<string, string> = {
        name: verifiedStudent.full_name,
      };
      if (receiptEmail.trim().includes('@')) {
        prefill.email = receiptEmail.trim();
      }
      const cleanPhone = mobileNumber.replace(/[^\d+]/g, '');
      if (cleanPhone.length >= 10) {
        prefill.contact = cleanPhone;
      }

      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amountPaise,
        currency: orderData.currency || 'INR',
        name: orderData.institutionName || institutionName || 'Fee Counter',
        description: `${verifiedStudent.full_name} (${verifiedStudent.student_code})`,
        order_id: orderData.orderId,
        prefill,
        theme: { color: '#185adb' },
        modal: {
          ondismiss: () => setProcessing(false),
        },
        handler: async (response: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifyRes = await fetch('/api/institution/fees/razorpay/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                student_id: verifiedStudent.id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                receipt_email: receiptEmail.trim(),
                title: title.trim(),
                term: term.trim(),
              }),
            });
            const verifyData = await verifyRes.json();
            if (!verifyRes.ok || !verifyData.success) {
              throw new Error(verifyData.error || 'Payment verification failed.');
            }

            const newPaid = Number(verifyData.studentBalance?.fee_amount_paid ?? verifiedStudent.fee_amount_paid + amountNum);
            const newDue = Number(verifyData.studentBalance?.fee_amount_due ?? Math.max(0, verifiedStudent.fee_amount_due - amountNum));
            const nextStatus = verifyData.studentBalance?.fee_status || (newDue <= 0 ? 'paid' : 'partial');

            setVerifiedStudent((prev) =>
              prev
                ? {
                    ...prev,
                    fee_amount_paid: newPaid,
                    fee_amount_due: newDue,
                    fee_status: nextStatus,
                  }
                : null
            );
            setReceiptResult({
              receiptNumber: verifyData.receipt?.receipt_number || '',
              transactionId: response.razorpay_payment_id,
              paidAmount: Number(verifyData.receipt?.amount_paid ?? amountNum),
              newPaidTotal: newPaid,
              newDueTotal: newDue,
              feeStatus: nextStatus,
            });
            onSuccess(`Online payment of ₹${amountNum.toLocaleString('en-IN')} recorded.`);
            onPaymentRecorded();
          } catch (err: any) {
            onError(err?.message || 'Unable to verify Razorpay payment.');
          } finally {
            setProcessing(false);
          }
        },
      });

      rzp.on('payment.failed', (failRes: any) => {
        onError(failRes?.error?.description || 'Razorpay payment failed.');
        setProcessing(false);
      });

      rzp.open();
    } catch (err: any) {
      onError(err?.message || 'Razorpay initialization failed.');
      setProcessing(false);
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifiedStudent) return;

    const amountNum = Number(customAmount);
    if (!amountNum || isNaN(amountNum) || amountNum < 1) {
      onError('Enter a valid amount of ₹1 or more.');
      return;
    }

    if (paymentChannel === 'razorpay') {
      await handleRazorpayCheckout(amountNum);
      return;
    }

    try {
      setProcessing(true);
      const res = await fetch('/api/institution/fees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'record_payment',
          student_id: verifiedStudent.id,
          student_code: verifiedStudent.student_code,
          amount_paid: amountNum,
          payment_mode: offlineMode,
          transaction_id: transactionRef.trim(),
          title: title.trim() || 'Fee Payment',
          term: term.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to record payment');
      }

      const newPaid = Number(data.result?.fee_amount_paid ?? verifiedStudent.fee_amount_paid + amountNum);
      const newDue = Number(data.result?.fee_amount_due ?? Math.max(0, verifiedStudent.fee_amount_due - amountNum));
      const nextStatus = data.result?.fee_status || (newDue <= 0 ? 'paid' : 'partial');

      setVerifiedStudent((prev) =>
        prev
          ? {
              ...prev,
              fee_amount_paid: newPaid,
              fee_amount_due: newDue,
              fee_status: nextStatus,
            }
          : null
      );
      setReceiptResult({
        receiptNumber: data.receipt?.receipt_number || '',
        transactionId: data.receipt?.transaction_id || transactionRef.trim(),
        paidAmount: amountNum,
        newPaidTotal: newPaid,
        newDueTotal: newDue,
        feeStatus: nextStatus,
      });
      onSuccess(`Receipt ${data.receipt?.receipt_number || ''} recorded.`);
      onPaymentRecorded();
    } catch (err: any) {
      onError(err?.message || 'Payment recording failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[85] flex items-center justify-center p-4 sm:p-6 bg-slate-950/50 backdrop-blur-sm"
        onClick={() => { if (!processing) onClose(); }}
      >
        <div
          className="bg-white rounded-2xl w-full max-w-lg border border-slate-200 shadow-2xl overflow-hidden max-h-[88vh] flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#185adb]" />
            <h3 className="text-sm font-bold text-slate-900">
              {receiptResult
                ? 'Fee Payment Confirmed'
                : verifiedStudent
                ? 'Student Fee Payment Module'
                : 'Verify Student Identity'}
            </h3>
          </div>
          <button
            type="button"
            disabled={processing}
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step 1: Manual (Reg # + DOB) OR NFC/RFID Card */}
        {!verifiedStudent ? (
          <form onSubmit={handleLookup} className="p-5 space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setLookupMode('manual');
                  setLookupError('');
                }}
                className={cn(
                  'py-1.5 px-3 rounded-lg font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors',
                  lookupMode === 'manual' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                )}
              >
                <Hash className="w-3.5 h-3.5" />
                <span>Manual (Reg # + DOB)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setLookupMode('nfc');
                  setLookupError('');
                }}
                className={cn(
                  'py-1.5 px-3 rounded-lg font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors',
                  lookupMode === 'nfc' ? 'bg-white text-[#185adb] shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                )}
              >
                <ScanLine className="w-3.5 h-3.5" />
                <span>NFC / RFID Card</span>
              </button>
            </div>

            {lookupError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                {lookupError}
              </div>
            )}

            {lookupMode === 'manual' ? (
              <>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Registration Number or Gmail <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Hash className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      autoFocus
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Enter registration ID or student email"
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-900 focus:outline-none focus:border-[#185adb]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Date of Birth <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="date"
                      required
                      value={dob}
                      onChange={(e) => setDob(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-900 focus:outline-none focus:border-[#185adb]"
                    />
                  </div>
                </div>
              </>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Scan NFC / RFID Card UID <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <ScanLine className="w-3.5 h-3.5 text-[#185adb] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      autoFocus
                      value={cardUid}
                      onChange={(e) => setCardUid(e.target.value.toUpperCase())}
                      placeholder="Tap card on USB reader or enter UID"
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono font-semibold text-slate-900 focus:outline-none focus:border-[#185adb]"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleWebNfcScan}
                  disabled={nfcListening || lookupLoading}
                  className="w-full py-2.5 px-3 rounded-xl border border-sky-200 bg-sky-50/70 hover:bg-sky-100/70 text-[#185adb] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Radio className={cn('w-4 h-4', nfcListening && 'animate-pulse')} />
                  <span>{nfcListening ? 'Waiting for NFC card tap...' : 'Tap Card via Web NFC (Android)'}</span>
                </button>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={lookupLoading}
                className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {lookupLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserCheck className="w-3.5 h-3.5" />}
                <span>{lookupLoading ? 'Verifying...' : lookupMode === 'nfc' ? 'Scan & Open Payment' : 'Verify & Open Payment'}</span>
              </button>
            </div>
          </form>
        ) : receiptResult ? (
          /* Step 3: Confirmed Receipt & Updated DB Balances */
          <div className="p-6 space-y-5 text-xs overflow-y-auto">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto text-emerald-600">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="text-base font-bold text-slate-900">
                ₹{receiptResult.paidAmount.toLocaleString('en-IN')} Recorded Successfully
              </div>
              <p className="text-slate-500">
                {verifiedStudent.full_name} ({verifiedStudent.student_code})
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Receipt Number</span>
                <span className="font-mono font-bold text-slate-900">{receiptResult.receiptNumber || '—'}</span>
              </div>
              {receiptResult.transactionId && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Payment Ref</span>
                  <span className="font-mono font-semibold text-slate-800">{receiptResult.transactionId}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-slate-200/80">
                <span className="text-slate-500">Updated Total Paid</span>
                <span className="font-bold text-emerald-600">
                  ₹{receiptResult.newPaidTotal.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">New Pending Due</span>
                <span className="font-bold text-rose-600">
                  ₹{receiptResult.newDueTotal.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-bold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          /* Step 2: Verified Student Details + Custom Amount + Razorpay / Offline */
          <form onSubmit={handleSubmitPayment} className="p-5 space-y-4 text-xs overflow-y-auto">
            <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-slate-900">{verifiedStudent.full_name}</div>
                  <div className="text-[11px] text-slate-600 font-mono">
                    ID: {verifiedStudent.student_code}
                    {verifiedStudent.class_grade
                      ? ` • ${verifiedStudent.class_grade}${verifiedStudent.section ? `-${verifiedStudent.section}` : ''}`
                      : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setVerifiedStudent(null);
                    setLookupError('');
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 text-[11px] font-semibold cursor-pointer"
                >
                  <ArrowLeft className="w-3 h-3" /> Change
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-sky-200/60 text-[11px]">
                <div>
                  <span className="text-slate-500 block">Guardian Name</span>
                  <span className="font-semibold text-slate-800">
                    {verifiedStudent.guardian_name || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Date of Birth</span>
                  <span className="font-mono font-semibold text-slate-800">
                    {verifiedStudent.dob || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Total Paid So Far</span>
                  <span className="font-bold text-emerald-700">
                    ₹{verifiedStudent.fee_amount_paid.toLocaleString('en-IN')}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Pending Due</span>
                  <span className="font-bold text-rose-600">
                    ₹{verifiedStudent.fee_amount_due.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            {/* Editable Receipt Contact Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Mobile Number</label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value)}
                    placeholder="Enter mobile number"
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Gmail / Receipt Email</label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={receiptEmail}
                    onChange={(e) => setReceiptEmail(e.target.value)}
                    placeholder="Enter receipt email"
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium"
                  />
                </div>
              </div>
            </div>

            {/* Custom Amount */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-slate-700">
                  Amount to Pay (₹) <span className="text-rose-500">*</span>
                </label>
                {verifiedStudent.fee_amount_due > 0 && (
                  <button
                    type="button"
                    onClick={() => setCustomAmount(String(verifiedStudent.fee_amount_due))}
                    className="text-[11px] font-semibold text-[#185adb] hover:underline cursor-pointer"
                  >
                    Fill Due (₹{verifiedStudent.fee_amount_due.toLocaleString('en-IN')})
                  </button>
                )}
              </div>
              <div className="relative">
                <IndianRupee className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value)}
                  placeholder="Enter custom amount"
                  className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-sm font-bold text-slate-900 focus:outline-none focus:border-[#185adb]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Fee Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Fee Payment"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Term / Note</label>
                <input
                  type="text"
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
            </div>

            {/* Channel Selector: Razorpay Online vs Office Desk */}
            <div className="space-y-2">
              <label className="block font-bold text-slate-700">Payment Method</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!razorpayEnabled}
                  onClick={() => setPaymentChannel('razorpay')}
                  className={cn(
                    'p-2.5 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
                    paymentChannel === 'razorpay'
                      ? 'border-[#185adb] bg-sky-50/70 text-[#185adb] ring-2 ring-[#185adb]/15'
                      : 'border-slate-200 bg-slate-50/70 text-slate-700'
                  )}
                >
                  <div className="font-bold flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" /> Pay with Razorpay
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    {razorpayEnabled ? 'Online UPI / Card / NetBanking' : 'Not enabled for this school'}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentChannel('offline')}
                  className={cn(
                    'p-2.5 rounded-xl border text-left transition-all cursor-pointer',
                    paymentChannel === 'offline'
                      ? 'border-slate-900 bg-slate-100 text-slate-900 ring-2 ring-slate-900/10'
                      : 'border-slate-200 bg-slate-50/70 text-slate-700'
                  )}
                >
                  <div className="font-bold">Direct Counter Entry</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Cash / Direct UPI / Bank</div>
                </button>
              </div>
            </div>

            {paymentChannel === 'offline' && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Counter Mode</label>
                  <select
                    value={offlineMode}
                    onChange={(e) => setOfflineMode(e.target.value)}
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Card">Card</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Transaction Ref</label>
                  <input
                    type="text"
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                    placeholder="Optional"
                    className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl font-mono"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={processing}
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={processing}
                className="px-4 py-2 rounded-xl bg-[#185adb] hover:bg-[#1344a8] text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {processing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <IndianRupee className="w-3.5 h-3.5" />
                )}
                <span>
                  {processing
                    ? 'Processing...'
                    : paymentChannel === 'razorpay'
                    ? 'Pay with Razorpay'
                    : 'Record Payment'}
                </span>
              </button>
            </div>
          </form>
        )}
        </div>
      </div>
    </ModalPortal>
  );
}
