<?php
/**
 * Vocabulario único de estados de un envío, compartido por Ver mis envíos y el pedido.
 *
 * @package AndreaniPlugin
 */

defined( 'ABSPATH' ) || exit;

class Andreani_Shipment_Status {

	const NOT_PACKAGED    = 'not_packaged';
	const ERROR           = 'error';
	const PAYMENT_PENDING = 'payment_pending';
	const TO_SHIP         = 'to_ship';
	const IN_TRANSIT      = 'in_transit';
	const READY_PICKUP    = 'ready_pickup';
	const NOT_DELIVERED   = 'not_delivered';
	const DELIVERED       = 'delivered';

	const FROM_INTERNAL = array(
		'not_packaged'  => self::NOT_PACKAGED,
		'packaged'      => self::TO_SHIP,
		'pending_entry' => self::TO_SHIP,
		'ready'         => self::TO_SHIP,
		'in_transit'    => self::IN_TRANSIT,
		'ready_pickup'  => self::READY_PICKUP,
		'not_delivered' => self::NOT_DELIVERED,
		'delivered'     => self::DELIVERED,
		'error'         => self::ERROR,
	);

	/**
	 * @return string[] Los ocho estados, en el orden del recorrido del envío.
	 */
	public static function all() {
		return array(
			self::NOT_PACKAGED,
			self::ERROR,
			self::PAYMENT_PENDING,
			self::TO_SHIP,
			self::IN_TRANSIT,
			self::READY_PICKUP,
			self::NOT_DELIVERED,
			self::DELIVERED,
		);
	}

	/**
	 * @param string $internal        Estado interno de Andreani_Shipments_List.
	 * @param bool   $has_error       Si el envío quedó sin generar por un error.
	 * @param bool   $payment_pending Si la tienda todavía no pagó el envío en Andreani.
	 * @return string Uno de los estados del vocabulario.
	 */
	public static function unify( $internal, $has_error = false, $payment_pending = false ) {
		if ( $has_error && self::NOT_PACKAGED === $internal ) {
			return self::ERROR;
		}

		if ( $payment_pending && 'packaged' === $internal ) {
			return self::PAYMENT_PENDING;
		}

		return isset( self::FROM_INTERNAL[ $internal ] ) ? self::FROM_INTERNAL[ $internal ] : self::ERROR;
	}

	/**
	 * @param array $item Envío con shipping_status, client_type, payment_status y last_error.
	 * @return string Estado del vocabulario.
	 */
	public static function for_item( array $item ) {
		return self::unify(
			isset( $item['shipping_status'] ) ? $item['shipping_status'] : self::NOT_PACKAGED,
			! empty( $item['last_error'] ),
			Andreani_Shipments_List::is_payment_pending( $item )
		);
	}

	/**
	 * @param string $status Estado del vocabulario.
	 * @return string
	 */
	public static function label( $status ) {
		$labels = array(
			self::NOT_PACKAGED    => __( 'Sin generar', 'andreani-shipping' ),
			self::ERROR           => __( 'Con error', 'andreani-shipping' ),
			self::PAYMENT_PENDING => __( 'Pendiente de pago', 'andreani-shipping' ),
			self::TO_SHIP         => __( 'Para despachar', 'andreani-shipping' ),
			self::IN_TRANSIT      => __( 'En camino', 'andreani-shipping' ),
			self::READY_PICKUP    => __( 'Listo para retirar', 'andreani-shipping' ),
			self::NOT_DELIVERED   => __( 'No entregado', 'andreani-shipping' ),
			self::DELIVERED       => __( 'Entregado', 'andreani-shipping' ),
		);

		return isset( $labels[ $status ] ) ? $labels[ $status ] : $labels[ self::ERROR ];
	}

	/**
	 * @param string $status Estado del vocabulario.
	 * @return string Explicación para el tooltip y la guía.
	 */
	public static function hint( $status ) {
		$hints = array(
			self::NOT_PACKAGED    => __( 'Todavía no generaste este envío en Andreani.', 'andreani-shipping' ),
			self::ERROR           => __( 'No se pudo generar el envío. Revisá el motivo y reintentá.', 'andreani-shipping' ),
			self::PAYMENT_PENDING => __( 'Falta que pagues este envío en Andreani Pymes.', 'andreani-shipping' ),
			self::TO_SHIP         => __( 'Imprimí la etiqueta y llevalo a la sucursal.', 'andreani-shipping' ),
			self::IN_TRANSIT      => __( 'Andreani ya lo tiene y está viajando.', 'andreani-shipping' ),
			self::READY_PICKUP    => __( 'Llegó a la sucursal. Tu comprador ya puede buscarlo.', 'andreani-shipping' ),
			self::NOT_DELIVERED   => __( 'Andreani no pudo entregarlo. Puede volver a intentarlo.', 'andreani-shipping' ),
			self::DELIVERED       => __( 'Lo recibió el destinatario.', 'andreani-shipping' ),
		);

		return isset( $hints[ $status ] ) ? $hints[ $status ] : $hints[ self::ERROR ];
	}

	/**
	 * @param string $status Estado del vocabulario.
	 * @return string Clase del status pill.
	 */
	public static function css_class( $status ) {
		$classes = array(
			self::PAYMENT_PENDING => 'andr-status--warning',
			self::TO_SHIP         => 'andr-status--ready',
		);

		return isset( $classes[ $status ] ) ? $classes[ $status ] : 'andr-status--' . str_replace( '_', '-', $status );
	}

	public static function icon( $status ) {
		$icons = array(
			self::NOT_PACKAGED => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22V12"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M20.5 7.27 12 12 3.5 7.27"/><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/></svg>',
			self::ERROR => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
			self::PAYMENT_PENDING => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
			self::TO_SHIP => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="16.5" y1="9.4" x2="7.5" y2="4.21"/><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>',
			self::IN_TRANSIT => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 3h15v13H1z"/><path d="M16 8h4l3 3v5h-7V8z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>',
			self::READY_PICKUP => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2 7 2-4h16l2 4"/><path d="M4 7v13a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V7"/><path d="M2 7h20"/><path d="M9 21V12h6v9"/></svg>',
			self::NOT_DELIVERED => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
			self::DELIVERED => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>',
		);

		return isset( $icons[ $status ] ) ? $icons[ $status ] : $icons[ self::ERROR ];
	}
}
