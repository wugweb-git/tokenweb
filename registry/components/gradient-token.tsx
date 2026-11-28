'use client'

import { Blend } from 'lucide-react'

import { BaseIconToken, type BaseIconTokenProps } from './icon-token'

type GradientTokenProps = Omit<BaseIconTokenProps, 'icon'> & {
  icon?: BaseIconTokenProps['icon']
}

function GradientToken({ icon: Icon = Blend, ...props }: GradientTokenProps) {
  return <BaseIconToken icon={Icon} {...props} />
}

export { GradientToken, type GradientTokenProps }
