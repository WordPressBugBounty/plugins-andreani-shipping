<?php
/**
 * Cuerpo de la pill Fecha.
 *
 * @package AndreaniPlugin
 */

defined( 'ABSPATH' ) || exit;

$andreani_range_presets = array(
	'today'      => __( 'Hoy', 'andreani-shipping' ),
	'yesterday'  => __( 'Ayer', 'andreani-shipping' ),
	'last-7'     => __( 'Últimos 7 días', 'andreani-shipping' ),
	'last-15'    => __( 'Últimos 15 días', 'andreani-shipping' ),
	'last-30'    => __( 'Últimos 30 días', 'andreani-shipping' ),
	'month'      => __( 'Este mes', 'andreani-shipping' ),
	'last-month' => __( 'Mes pasado', 'andreani-shipping' ),
);
?>
<div class="andreani-range">
	<div class="andreani-range__presets" role="group" aria-label="<?php esc_attr_e( 'Rango rápido', 'andreani-shipping' ); ?>">
		<?php foreach ( $andreani_range_presets as $andreani_preset => $andreani_preset_label ) : ?>
			<button type="button" class="andreani-range__preset" data-range-preset="<?php echo esc_attr( $andreani_preset ); ?>" aria-pressed="false"><?php echo esc_html( $andreani_preset_label ); ?></button>
		<?php endforeach; ?>
	</div>
	<div class="andreani-range__main">
		<div class="andreani-range__fields">
			<label class="andreani-range__field">
				<span><?php esc_html_e( 'Desde', 'andreani-shipping' ); ?></span>
				<input type="text" class="andreani-range__input" data-range-field="from" inputmode="numeric" maxlength="10" autocomplete="off" placeholder="<?php esc_attr_e( 'dd/mm/aaaa', 'andreani-shipping' ); ?>" />
			</label>
			<label class="andreani-range__field">
				<span><?php esc_html_e( 'Hasta', 'andreani-shipping' ); ?></span>
				<input type="text" class="andreani-range__input" data-range-field="to" inputmode="numeric" maxlength="10" autocomplete="off" placeholder="<?php esc_attr_e( 'dd/mm/aaaa', 'andreani-shipping' ); ?>" />
			</label>
		</div>
		<div class="andreani-range__calendar" data-range-calendar></div>
	</div>
	<input type="hidden" name="andreani_date_from" value="" />
	<input type="hidden" name="andreani_date_to" value="" />
</div>
