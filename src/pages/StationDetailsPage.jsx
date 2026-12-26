import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  MapPin,
  Clock,
  Zap,
  Star,
  Navigation,
  ExternalLink,
  Car,
  Bike,
  CheckCircle2,
  Send,
} from 'lucide-react';
import { Layout } from '../components/Layout.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { AvailabilityBanner } from '../components/AvailabilityBanner.jsx';
import { StationMap } from '../components/StationMap.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import {
  formatINR,
  formatDateTime,
  CONNECTOR_INFO,
  vehicleCategoryLabel,
  getGoogleMapsDirectionsUrl,
  getOsmDirectionsUrl,
  getOsmSourceUrl,
} from '../lib/format.js';

export function StationDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [station, setStation] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [savingReview, setSavingReview] = useState(false);

  useEffect(() => {
    setLoading(true);
    api(`/stations/${id}`)
      .then((d) => {
        setStation(d.station);
        setReviews(d.reviews || []);
      })
      .catch((err) => setError(err.message || 'Station not found'))
      .finally(() => setLoading(false));
  }, [id]);

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate('/auth', { state: { from: `/stations/${id}` } });
      return;
    }
    setSavingReview(true);
    try {
      const res = await api(`/stations/${id}/reviews`, {
        method: 'POST',
        body: { rating, comment },
      });
      setReviews(res.reviews);
      setStation((prev) => ({
        ...prev,
        rating_avg: res.rating_avg,
        review_count: res.review_count,
      }));
      setComment('');
      showToast('Thank you! Your review has been saved.', 'success');
    } catch (err) {
      showToast(err.message || 'Could not post review.', 'error');
    } finally {
      setSavingReview(false);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="h-96 animate-pulse rounded-3xl border border-charcoal-200 bg-white" />
      </Layout>
    );
  }

  if (error || !station) {
    return (
      <Layout>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center">
          <p className="text-sm font-bold text-rose-800">{error || 'Station not found'}</p>
          <Link to="/map" className="mt-4 inline-block rounded-xl bg-charcoal-900 px-4 py-2 text-xs font-bold text-white">
            Back to Map
          </Link>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <Link
        to="/map"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-charcoal-600 hover:text-volt-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to stations map
      </Link>

      {/* Hero Info Card */}
      <div className="mt-3 overflow-hidden rounded-3xl border border-charcoal-200 bg-white shadow-sm">
        <div className="bg-charcoal-900 px-6 py-6 text-white sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <AvailabilityBanner
                source={station.data_source}
                locationSource={station.location_source}
                compact
              />
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-charcoal-200">
                {station.operator}
              </span>
              {getOsmSourceUrl(station.external_id) && (
                <a
                  href={getOsmSourceUrl(station.external_id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/30"
                >
                  OpenStreetMap Record <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
            {station.rating_avg > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-bold">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {station.rating_avg.toFixed(1)}
                <span className="font-normal text-charcoal-300">
                  ({station.review_count} review{station.review_count === 1 ? '' : 's'})
                </span>
              </span>
            )}
          </div>

          <div className="mt-4 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
            <div>
              <h1 className="text-2xl font-extrabold sm:text-3xl">{station.name}</h1>
              <p className="mt-1.5 flex items-center gap-1.5 text-sm text-charcoal-300">
                <MapPin className="h-4 w-4 shrink-0 text-volt-400" />
                {station.address}, {station.city}, {station.state} – {station.pincode}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-charcoal-300">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-volt-400" />
                  {station.operating_hours}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Zap className="h-3.5 w-3.5 text-volt-400" />
                  {station.min_power_kw}–{station.max_power_kw} kW
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-2xl bg-white/10 px-4 py-2.5 text-right ring-1 ring-white/10">
                <p className="text-[11px] text-charcoal-300">Tariff Rate</p>
                <p className="tabular-nums text-2xl font-extrabold text-volt-400">
                  {formatINR(station.price_per_kwh)}
                  <span className="text-xs font-medium text-charcoal-300">/kWh</span>
                </p>
              </div>
              <Link
                to={`/stations/${station.id}/book`}
                className="inline-flex items-center gap-2 rounded-2xl bg-volt-500 px-6 py-4 text-sm font-extrabold text-white shadow-lg transition hover:bg-volt-400"
              >
                <Zap className="h-4 w-4" />
                Book a Slot
              </Link>
            </div>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 divide-x divide-y divide-charcoal-100 sm:grid-cols-4 sm:divide-y-0">
          {[
            { label: 'Total Bays', value: station.total_slots, cls: 'text-charcoal-900' },
            { label: 'Available', value: station.available_slots, cls: 'text-volt-600' },
            { label: 'Occupied', value: station.occupied_slots, cls: 'text-amber-600' },
            { label: 'Out of Service', value: station.maintenance_slots, cls: 'text-rose-600' },
          ].map((item) => (
            <div key={item.label} className="px-5 py-4 text-center">
              <p className={`tabular-nums text-2xl font-extrabold ${item.cls}`}>{item.value}</p>
              <p className="text-xs font-medium text-charcoal-500">{item.label}</p>
            </div>
          ))}
        </div>
      </div>

      <AvailabilityBanner source={station.data_source} className="mt-4" />

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Left: Slots + Reviews */}
        <div className="space-y-6 lg:col-span-7">
          {/* Charging Bays */}
          <section className="rounded-2xl border border-charcoal-200 bg-white p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-extrabold text-charcoal-900">
                Charging Bays &amp; Connectors
              </h2>
              <Link
                to={`/stations/${station.id}/book`}
                className="text-xs font-bold text-volt-700 hover:underline"
              >
                Choose time &amp; reserve →
              </Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {station.slots.map((sl) => (
                <div
                  key={sl.id}
                  className="flex flex-col justify-between rounded-xl border border-charcoal-200 p-3.5 transition hover:border-volt-300"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-sm font-extrabold text-charcoal-900">
                        Bay {sl.label}
                      </span>
                      <p className="mt-0.5 text-xs font-semibold text-charcoal-600">
                        {sl.connector_type} · {sl.power_kw} kW
                      </p>
                    </div>
                    <StatusBadge status={sl.status} />
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-charcoal-100 pt-2.5 text-[11px]">
                    <span className="inline-flex items-center gap-1 font-medium text-charcoal-500">
                      {sl.vehicle_category === 'two_wheeler' ? (
                        <Bike className="h-3.5 w-3.5" />
                      ) : (
                        <Car className="h-3.5 w-3.5" />
                      )}
                      {vehicleCategoryLabel(sl.vehicle_category)}
                    </span>
                    <span className="font-bold text-charcoal-800 tabular-nums">
                      {formatINR(sl.price_per_kwh)}/kWh
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Reviews */}
          <section className="rounded-2xl border border-charcoal-200 bg-white p-5">
            <h2 className="text-base font-extrabold text-charcoal-900">
              Customer Ratings &amp; Reviews
            </h2>

            <form onSubmit={handleReviewSubmit} className="mt-4 rounded-xl bg-charcoal-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-charcoal-700">Rate this station</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className="p-0.5"
                    >
                      <Star
                        className={`h-5 w-5 ${
                          star <= rating ? 'fill-amber-400 text-amber-400' : 'text-charcoal-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={2}
                required
                minLength={5}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={
                  user
                    ? 'Share charging speed, bay cleanliness, or wait experience...'
                    : 'Sign in to leave a review...'
                }
                className="mt-2.5 w-full rounded-xl border border-charcoal-200 bg-white px-3 py-2 text-xs outline-none focus:border-volt-500"
              />
              <div className="mt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={savingReview}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-charcoal-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-charcoal-800 disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" />
                  {user ? (savingReview ? 'Posting…' : 'Post Review') : 'Sign In to Review'}
                </button>
              </div>
            </form>

            <div className="mt-4 divide-y divide-charcoal-100">
              {reviews.length === 0 ? (
                <p className="py-4 text-xs text-charcoal-500">
                  No reviews yet — be the first EV owner to share feedback.
                </p>
              ) : (
                reviews.map((r) => (
                  <div key={r.id} className="py-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-charcoal-900">{r.user_name}</span>
                      <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-amber-600">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        {r.rating}.0
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-charcoal-600">{r.comment}</p>
                    <p className="mt-1 text-[10px] text-charcoal-400">
                      {formatDateTime(r.created_at)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Right: Map, Directions & Amenities */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-2xl border border-charcoal-200 bg-white p-4">
            <h3 className="mb-3 text-sm font-extrabold text-charcoal-900">Station Location</h3>
            <StationMap
              stations={[station]}
              selectedStationId={station.id}
              heightClass="h-[260px]"
            />
            <div className="mt-3 grid grid-cols-2 gap-2">
              <a
                href={getGoogleMapsDirectionsUrl(station.lat, station.lng)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-charcoal-900 px-3 py-2.5 text-xs font-bold text-white hover:bg-charcoal-800"
              >
                <Navigation className="h-3.5 w-3.5 text-volt-400" />
                Google Maps
              </a>
              <a
                href={getOsmDirectionsUrl(station.lat, station.lng)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-charcoal-200 px-3 py-2.5 text-xs font-bold text-charcoal-700 hover:bg-charcoal-50"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                OpenStreetMap
              </a>
            </div>
          </div>

          <div className="rounded-2xl border border-charcoal-200 bg-white p-5">
            <h3 className="text-sm font-extrabold text-charcoal-900">Amenities &amp; Compatibility</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {station.amenity_tags?.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-xl bg-charcoal-50 px-3 py-1.5 text-xs font-semibold text-charcoal-700 ring-1 ring-charcoal-200/70"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-volt-600" />
                  {tag}
                </span>
              ))}
            </div>
            <div className="mt-4 border-t border-charcoal-100 pt-4">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-charcoal-400">
                Supported Connectors
              </p>
              <div className="flex flex-wrap gap-1.5">
                {station.connectors?.map((c) => (
                  <span
                    key={c}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                      CONNECTOR_INFO[c]?.badge || 'border-charcoal-200 bg-charcoal-50 text-charcoal-700'
                    }`}
                  >
                    {c}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
