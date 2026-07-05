import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const nett = await deploy("NettClearingHouse", {
    from: deployer,
    log: true,
  });

  console.log(`NettClearingHouse: `, nett.address);
};
export default func;
func.id = "deploy_nett";
func.tags = ["NettClearingHouse"];
