package bo.saludplena.bundles;

enum PricingMode {
    /** La suma de sus productos. Sigue sola los cambios de precio y de tipo de cambio. */
    SUM_OF_ITEMS,
    /** Un precio propio en bolivianos, que solo cambia a mano. */
    FIXED_PRICE
}
