//
//  ZonesView.swift
//  Created by Michael Simms on 1/23/23.
//

import SwiftUI

let FUNCTIONAL_THRESHOLD_PACE_STR: String = "Functional Threshold Pace" // Pace that could be held for one hour, max effort
let TEMPO_RUN_PACE_STR: String = "Tempo Run Pace"
let EASY_RUN_PACE_STR: String = "Easy Run Pace"
let LONG_RUN_PACE_STR: String = "Long Run Pace"

struct ZonesView: View {
	enum Field: Hashable {
		case ftp
	}

	@ObservedObject var zonesVM: ZonesVM = ZonesVM()
	@State private var showingFtpHelp: Bool = false
	@State private var showingPowerZonesHelp: Bool = false
	@State private var showingCooperTestHelp: Bool = false

	/// @brief Utility function for converting a number of seconds into HH:MMSS format
	func formatAsHHMMSS(numSeconds: Double) -> String {
		let SECS_PER_DAY  = 86400
		let SECS_PER_HOUR = 3600
		let SECS_PER_MIN  = 60
		var tempSeconds   = Int(numSeconds)

		let days     = (tempSeconds / SECS_PER_DAY)
		tempSeconds -= (days * SECS_PER_DAY)
		let hours    = (tempSeconds / SECS_PER_HOUR)
		tempSeconds -= (hours * SECS_PER_HOUR)
		let minutes  = (tempSeconds / SECS_PER_MIN)
		tempSeconds -= (minutes * SECS_PER_MIN)
		let seconds  = (tempSeconds % SECS_PER_MIN)

		if days > 0 {
			return String(format: "%02d:%02d:%02d:%02d", days, hours, minutes, seconds)
		}
		else if hours > 0 {
			return String(format: "%02d:%02d:%02d", hours, minutes, seconds)
		}
		return String(format: "%02d:%02d", minutes, seconds)
	}

	func convertSpeedToPaceDisplayString(speedMetersPerMin: Double) -> String {
		if speedMetersPerMin > 0.0 {
			let unitSystem = Preferences.preferredUnitSystem()
			if unitSystem == UNIT_SYSTEM_METRIC {
				let paceSecPerKm = 60.0 / (speedMetersPerMin / 1000.0)
				return self.formatAsHHMMSS(numSeconds: paceSecPerKm) + " min/km"
			}
			else if unitSystem == UNIT_SYSTEM_US_CUSTOMARY {
				let METERS_PER_MILE = 1609.34
				let paceSecPerMile = 60.0 / (speedMetersPerMin / METERS_PER_MILE)
				return self.formatAsHHMMSS(numSeconds: paceSecPerMile) + " min/mile"
			}
		}
		return String(speedMetersPerMin)
	}

	func convertPaceToDisplayString(paceSecsPerMeter: Double) -> String {
		if paceSecsPerMeter > 0.0 {
			let unitSystem = Preferences.preferredUnitSystem()
			if unitSystem == UNIT_SYSTEM_METRIC {
				let paceSecPerKm = paceSecsPerMeter * 1000.0
				return self.formatAsHHMMSS(numSeconds: paceSecPerKm) + " min/km"
			}
			else if unitSystem == UNIT_SYSTEM_US_CUSTOMARY {
				let METERS_PER_MILE = 1609.34
				let paceSecPerMile = paceSecsPerMeter * METERS_PER_MILE
				return self.formatAsHHMMSS(numSeconds: paceSecPerMile) + " min/mile"
			}
		}
		return String(paceSecsPerMeter)
	}

	var body: some View {
		ScrollView() {
			VStack(alignment: .center) {

				// Heart Rate Zones
				VStack(alignment: .center) {
					Text("Heart Rate Zones")
						.font(.system(size: 24))
						.bold()
						.padding(5)
					HStack() {
						if !self.zonesVM.hasHrData() {
							Image(systemName: "exclamationmark.circle")
							Text("Heart rate zones are not available because your resting and maximum heart rates have not been calculated and age has not been set.")
						}
					}

					HStack() {
						if self.zonesVM.hasHrData() {
							VStack() {
								let hrZonesResult = self.zonesVM.listHrZones()
								BarChartView(bars: hrZonesResult, color: Color.red, units: "BPM", description: self.zonesVM.hrZonesDescription)
									.frame(height:256)
									.font(.system(.caption))
								Text("")
								Text("")
								Text("BPM")
									.bold()
								Text(self.zonesVM.hrZonesDescription)
							}
						}
					}
				}
				.frame(maxWidth: .infinity, maxHeight: .infinity)
				.padding(DEFAULT_INSET)
				.background(.ultraThinMaterial)
				.cornerRadius(20)
				.overlay(
					RoundedRectangle(cornerRadius: 20)
						.stroke(.ultraThinMaterial, lineWidth: 3)
				)
				.padding(DEFAULT_INSET)

				// Cycling Power Zones
				VStack(alignment: .center) {
					Text("Cycling Power Zones")
						.font(.system(size: 24))
						.bold()
						.padding(5)
					HStack() {
						if !self.zonesVM.hasPowerData() {
							Image(systemName: "exclamationmark.circle")
							Text("Cycling power zones were not calculated because your FTP has not been set.")
						}
					}

					HStack() {
						if self.zonesVM.hasPowerData() {
							VStack() {
								BarChartView(bars: self.zonesVM.listPowerZones(), color: Color.blue, units: "Watts", description: self.zonesVM.powerZonesDescription)
									.frame(height:256)
									.font(.system(.caption))
								Text("")
								Text("")
								Text("Watts")
									.bold()
								Text(self.zonesVM.powerZonesDescription)
							}
							.popover(isPresented: $showingPowerZonesHelp) {
								Text("Computed from FTP using the Andy Coggan formula.")
									.padding()
									.presentationCompactAdaptation(.popover)
							}
							.onTapGesture { showingPowerZonesHelp.toggle() }
						}
					}
				}
				.frame(maxWidth: .infinity, maxHeight: .infinity)
				.padding(DEFAULT_INSET)
				.background(.ultraThinMaterial)
				.cornerRadius(20)
				.overlay(
					RoundedRectangle(cornerRadius: 20)
						.stroke(.ultraThinMaterial, lineWidth: 3)
				)
				.padding(DEFAULT_INSET)

				// Run Training Paces
				VStack(alignment: .center) {
					Text("Run Training Paces")
						.font(.system(size: 24))
						.bold()
						.padding(5)
					VStack() {
						let runPacesResult = self.zonesVM.listRunTrainingPaces()
						ForEach([LONG_RUN_PACE_STR, EASY_RUN_PACE_STR, TEMPO_RUN_PACE_STR, FUNCTIONAL_THRESHOLD_PACE_STR], id:\.self) { paceName in
							if runPacesResult[paceName] != nil {
								HStack() {
									Text(paceName)
										.bold()
									Spacer()
									Text(self.convertSpeedToPaceDisplayString(speedMetersPerMin: runPacesResult[paceName]!))
										.font(.system(.body, design: .monospaced))
								}
								.padding(.bottom, 2)
							}
						}
					}
				}
				.frame(maxWidth: .infinity, maxHeight: .infinity)
				.padding(DEFAULT_INSET)
				.background(.ultraThinMaterial)
				.cornerRadius(20)
				.overlay(
					RoundedRectangle(cornerRadius: 20)
						.stroke(.ultraThinMaterial, lineWidth: 3)
				)
				.padding(DEFAULT_INSET)

				// Notes
				HStack() {
					Image(systemName: "questionmark.circle")
					Text("All the values used in these calculations are either read or estimated from HealthKit data.")
				}
				.frame(maxWidth: .infinity, maxHeight: .infinity)
				.padding(DEFAULT_INSET)
				.background(.ultraThinMaterial)
				.cornerRadius(20)
				.overlay(
					RoundedRectangle(cornerRadius: 20)
						.stroke(.ultraThinMaterial, lineWidth: 3)
				)
				.padding(DEFAULT_INSET)
			}
		}
	}
}
