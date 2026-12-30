<?php
/**
 * Dibujo y etiquetas de cómo viaja una unidad.
 *
 * @package AndreaniPlugin
 * @var array $strings Textos de Andreani_Product_Bultos::get_ui_strings().
 */

defined( 'ABSPATH' ) || exit;
?>
<div class="andr-dispatch__preview">
	<div class="andr-dispatch__simulator">
		<div class="andr-dispatch__stage">
			<svg data-andr="stage" role="img" aria-label="<?php echo esc_attr( $strings['pack_title'] ); ?>"></svg>
		</div>
		<div class="andr-dispatch__result" data-andr="result" aria-live="polite"></div>
	</div>
</div>
