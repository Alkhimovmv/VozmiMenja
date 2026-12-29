import assert from 'node:assert/strict'
import { rentalBookingLinkModels } from './rentalBookingLink'

const origin = 'https://vozmimenya.ru'

assert.deepEqual(rentalBookingLinkModels('/booking?equipment=karcher-puzzi-8-1', origin), ['karcher-puzzi-8-1'])
assert.deepEqual(
  rentalBookingLinkModels(
    `${origin}/booking/?equipment=jbl-partybox-710%2Cjbl-wireless-microphone%2Cjbl-partybox-710&utm_source=site`,
    origin,
  ),
  ['jbl-partybox-710', 'jbl-wireless-microphone'],
)
assert.deepEqual(rentalBookingLinkModels('/booking?equipment=insta360-x5', origin), ['insta360-x5'])
assert.deepEqual(rentalBookingLinkModels('/equipment/insta360-x5', origin, 'insta360-x5'), ['insta360-x5'])
assert.deepEqual(rentalBookingLinkModels('/equipment/insta360-x5', origin), [])
assert.deepEqual(rentalBookingLinkModels('/equipment/gopro-13', origin, 'insta360-x5'), [])
assert.deepEqual(rentalBookingLinkModels('/booking', origin), [])
assert.deepEqual(rentalBookingLinkModels('/booking/success?equipment=insta360-x5', origin), [])
assert.deepEqual(rentalBookingLinkModels('https://example.com/booking?equipment=insta360-x5', origin), [])

console.log('Rental booking link checks passed')
