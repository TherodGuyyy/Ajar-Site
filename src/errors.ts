export class ListingError extends Error {
  readonly code = "LISTING_INVALID";
  constructor(listingId: string, problem: string) {
    super(`Listing "${listingId}": ${problem}`);
    this.name = "ListingError";
  }
}
