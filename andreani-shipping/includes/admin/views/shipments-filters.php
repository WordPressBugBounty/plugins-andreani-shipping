<?php
/**
 * @package Andreani_Shipping
 *
 * @var bool $andreani_has_payment Si la cuenta paga los envíos en Andreani.
 */

defined( 'ABSPATH' ) || exit;

$andreani_status_options = array();
foreach ( Andreani_Shipments_Filters::status_options( $andreani_has_payment ) as $andreani_value => $andreani_status ) {
	$andreani_node_status      = Andreani_Shipments_Filters::PROBLEMS === $andreani_value ? Andreani_Shipment_Status::ERROR : $andreani_value;
	$andreani_status_options[] = array(
		'group'     => 'status',
		'value'     => $andreani_value,
		'label'     => $andreani_status[0],
		'help'      => $andreani_status[1],
		'separated' => Andreani_Shipments_Filters::PROBLEMS === $andreani_value,
		'step'      => Andreani_Shipments_Filters::PROBLEMS !== $andreani_value,
		'node'      => Andreani_Shipment_Status::icon( $andreani_node_status ),
		'tone'      => Andreani_Shipment_Status::css_class( $andreani_node_status ),
	);
}

$andreani_service_options = array();
foreach ( Andreani_Shipments_Filters::service_options() as $andreani_value => $andreani_name ) {
	$andreani_service_options[] = array(
		'group' => 'service',
		'value' => $andreani_value,
		'label' => $andreani_name,
		'node'  => Andreani_Product_Bultos::service_icon( strtr( $andreani_value, array( 'sucursal' => 'en-sucursal', 'llega_hoy' => 'llega-hoy' ) ) ),
	);
}

$andreani_pills = array(
	array( 'date', __( 'Fecha', 'andreani-shipping' ), ANDREANI_PLUGIN_DIR . 'includes/admin/views/shipments-filter-date.php', array() ),
	array( 'status', __( 'Estado', 'andreani-shipping' ), '', $andreani_status_options ),
	array( 'service', __( 'Servicio', 'andreani-shipping' ), '', $andreani_service_options ),
);

foreach ( $andreani_pills as list( $andreani_pill_key, $andreani_pill_title, $andreani_pill_body, $andreani_pill_options ) ) {
	require ANDREANI_PLUGIN_DIR . 'includes/admin/views/filter-pill.php';
}
